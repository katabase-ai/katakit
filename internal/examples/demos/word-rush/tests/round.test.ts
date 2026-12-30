import { EventLogPlugin } from '@katakit/core';
import { afterEach, expect, test, vi } from 'vitest';
import { createWordRushRound, makeWordRushRound, type WordRushRound } from '../src/word-rush/round';
import { WordRushPlugin } from '../src/word-rush/plugin';
import { TranscriptIngestionPlugin } from '../src/word-rush/transcript';
import { WordRushRequestError, type WordRushConnection } from '../src/wordRushModel';

const rounds: WordRushRound[] = [];
const round = () => {
  const value = createWordRushRound();
  rounds.push(value);
  return value;
};
const tags = (...values: string[]) => ({
  answers: Object.fromEntries(values.map((choice, i) => [`word_${i}`, { type: 'choice', choice }])),
});
type Request = WordRushConnection['decisions']['requestDecision'];
const connection = (
  tag: Request = async () => tags('begin'),
  judge: Request = async ({ body }) => ({
    answers: Object.fromEntries(
      Object.keys(JSON.parse(body).questions).map(key => [
        key,
        { type: 'noul', noul: key.startsWith('duplicate_') ? 0 : 1 },
      ])
    ),
  })
): WordRushConnection => ({
  maxBodyBytes: 16384,
  decisions: {
    model: 'judge',
    maxQuestions: 16,
    requestDecision: input =>
      Object.keys(JSON.parse(input.body).questions)[0]!.startsWith('word_')
        ? tag(input)
        : judge(input),
  },
});
const begin = (value: WordRushRound, connect = connection(), seconds: number | null = 60) =>
  value.game.begin({ category: '', seconds }, connect);
const hear = (value: WordRushRound, text = 'seal', id: string = crypto.randomUUID()) =>
  value.ingestTranscriptionSegment({ id, text, speaker: 'microphone', startMs: 0, endMs: 200 });
const settled = async (value: WordRushRound, cursor = 1) =>
  vi.waitFor(() => expect(value.content$.get()?.cursor).toBe(cursor));
afterEach(() => {
  rounds.splice(0).forEach(value => value.stop());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('an explicit admitted start owns a deadline; final input drains before sealing and judging finishes afterward', async () => {
  vi.useFakeTimers();
  const value = round();
  hear(value);
  vi.advanceTimersByTime(100000);
  expect(value.content$.get()).toBeNull();
  expect(value.collectedTranscriptionSegments$.get()).toEqual([]);
  begin(value);
  const started = value.content$.get()!;
  vi.advanceTimersByTime(60000);
  expect(value.content$.get()).toMatchObject({ phase: 'finishing', endedAt: started.deadline });
  hear(value);
  value.game.sealInput();
  hear(value, 'orca');
  await vi.advanceTimersByTimeAsync(0);
  expect(value.content$.get()).toMatchObject({
    phase: 'finished',
    notes: [{ text: 'seal' }],
    cursor: 1,
  });
  expect(value.collectedTranscriptionSegments$.get()).toHaveLength(1);
  // Judging can finish before the adapter delivers a turn boundary.
  expect(value.collectedConversationTurns$.get()).toEqual([]);
  value.completeTurn();
  expect(value.collectedConversationTurns$.get()).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(0);
});

test('untimed rounds and provisional input never start a timer or judge provisional text', () => {
  vi.useFakeTimers();
  const value = round();
  const request = vi.fn();
  begin(value, connection(request), null);
  value.game.updateProvisional({ text: 'seal', speaker: 'microphone' });
  vi.advanceTimersByTime(600000);
  expect(value.content$.get()).toMatchObject({ phase: 'running', seconds: null, deadline: null });
  expect(value.provisionalTranscriptionSegment$.get()?.text).toBe('seal');
  expect(request).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  value.game.sealInput();
  expect(value.provisionalTranscriptionSegment$.get()?.text).toBe('');
});

test('complete history restores before and after START without work, including exact challenge, input provenance and removals', async () => {
  vi.useFakeTimers();
  const live = round();
  begin(live);
  live.game.updateProvisional({ text: 'a seal', speaker: 'microphone' });
  hear(live, 'seal', 'source:one');
  await settled(live);
  live.game.remove(live.content$.get()!.notes[0]!.id);
  live.game.sealInput();
  live.completeTurn();
  const history = live.events$.getAll();
  const id = vi.spyOn(crypto, 'randomUUID');
  const timer = vi.spyOn(globalThis, 'setTimeout');
  const random = vi.spyOn(Math, 'random');
  const kit = makeWordRushRound(history);
  expect(kit.getObservables(WordRushPlugin).content$.get()).toEqual(live.content$.get());
  expect(
    kit.getObservables(TranscriptIngestionPlugin).collectedTranscriptionSegments$.get()
  ).toEqual(live.collectedTranscriptionSegments$.get());
  const running = kit.start();
  expect(running.getObservables(EventLogPlugin).events$.getAll()).toEqual(history);
  expect(id).not.toHaveBeenCalled();
  expect(timer).not.toHaveBeenCalled();
  expect(random).not.toHaveBeenCalled();
  running.stop();
  expect(running.getObservables(EventLogPlugin).events$.getAll()).toEqual(history);
  expect(id).not.toHaveBeenCalled();
});

test('restored pending input resumes only on connect, without reopening input or repeating processed output', async () => {
  const live = round();
  begin(
    live,
    connection(() => new Promise(() => {}))
  );
  hear(live, 'seal', 'one');
  const history = live.events$.getAll();
  const restored = createWordRushRound(history);
  rounds.push(restored);
  const request = vi.fn(async () => tags('begin'));
  expect(restored.events$.getAll()).toEqual(history);
  expect(restored.content$.get()?.cursor).toBe(0);
  restored.game.connect(connection(request));
  await settled(restored);
  restored.game.connect(connection(request));
  hear(restored, 'orca', 'two');
  expect(request).toHaveBeenCalledOnce();
  expect(restored.collectedTranscriptionSegments$.get()).toHaveLength(1);
});

test('single-flight judging retains arrivals and deduplicates source-qualified IDs', async () => {
  const value = round();
  let resolve!: (result: unknown) => void;
  const request = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise(_resolve => {
          resolve = _resolve;
        })
    )
    .mockResolvedValue(tags('begin'));
  begin(value, connection(request));
  hear(value, 'seal', 'mic:one');
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  hear(value, 'seal', 'mic:one');
  hear(value, 'orca', 'mic:two');
  expect(request).toHaveBeenCalledOnce();
  resolve(tags('begin'));
  await settled(value, 2);
  expect(value.content$.get()?.notes.map(note => note.text)).toEqual(['seal', 'orca']);
  expect(value.collectedTranscriptionSegments$.get()).toHaveLength(2);
  expect(request).toHaveBeenCalledTimes(2);
});

test('removals during a request remain excluded from accepted results', async () => {
  const value = round();
  let resolve!: (result: unknown) => void;
  const request = vi
    .fn()
    .mockResolvedValueOnce(tags('begin'))
    .mockImplementationOnce(
      () =>
        new Promise(_resolve => {
          resolve = _resolve;
        })
    );
  begin(value, connection(request));
  hear(value);
  await settled(value);
  hear(value);
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  value.game.remove(value.content$.get()!.notes[0]!.id);
  resolve(tags('begin'));
  await settled(value, 2);
  expect(value.content$.get()).toMatchObject({ notes: [], removed: ['seal'] });
});

test('malformed tags pause without consuming input; retry handles every retained arrival', async () => {
  const value = round();
  const request = vi
    .fn()
    .mockResolvedValueOnce(tags('invented'))
    .mockResolvedValue(tags('begin', 'outside', 'outside', 'outside'));
  begin(value, connection(request));
  hear(value);
  await vi.waitFor(() => expect(value.judge$.get().failure).toBeDefined());
  expect(value.game.failedResponse()).toBe(JSON.stringify(tags('invented'), null, 2));
  expect(JSON.stringify(value.judge$.get())).not.toContain('invented');
  hear(value, 'not an orca');
  expect(value.content$.get()?.cursor).toBe(0);
  value.game.retry();
  expect(value.game.failedResponse()).toBeUndefined();
  await settled(value, 2);
  expect(value.content$.get()?.notes).toHaveLength(1);
});

test.each([{}, { candidate_0: { type: 'refusal' } }, { candidate_0: { type: 'noul', noul: 1.1 } }])(
  'invalid decisions preserve pending input: %j',
  async answers => {
    const value = round();
    const connect = connection(undefined, async () => ({ answers }));
    begin(value, connect);
    hear(value);
    await vi.waitFor(() => expect(value.judge$.get().failure?.policy.code).toBe('decision_format'));
    expect(value.content$.get()).toMatchObject({ cursor: 0, judgments: [], notes: [] });
  }
);

test('replacing a connection can proceed even when the old transport ignores abort', async () => {
  const value = round();
  let resolve!: (result: unknown) => void;
  let signal!: AbortSignal;
  begin(
    value,
    connection(input => {
      signal = input.signal;
      return new Promise(_resolve => {
        resolve = _resolve;
      });
    })
  );
  hear(value);
  await vi.waitFor(() => expect(signal).toBeDefined());
  value.game.connect(connection());
  expect(signal.aborted).toBe(true);
  await settled(value);
  resolve(tags('begin'));
  await Promise.resolve();
  expect(value.content$.get()?.notes.map(note => note.text)).toEqual(['seal']);
});

test('stopping aborts requests, releases the deadline and rejects late decisions', async () => {
  vi.useFakeTimers();
  const value = createWordRushRound();
  let resolve!: (result: unknown) => void;
  let signal!: AbortSignal;
  const connect = connection(undefined, input => {
    signal = input.signal;
    return new Promise(_resolve => {
      resolve = _resolve;
    });
  });
  begin(value, connect);
  hear(value);
  await vi.advanceTimersByTimeAsync(0);
  value.stop();
  expect(signal.aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
  const history = value.events$.getAll();
  resolve({ answers: { candidate_0: { type: 'noul', noul: 1 } } });
  await Promise.resolve();
  expect(value.events$.getAll()).toEqual(history);
});

test('empty extraction skips eligibility checks; oversize input is retained', async () => {
  const value = round();
  const decide = vi.fn();
  const connect = connection(async () => tags('outside'), decide);
  begin(value, connect);
  hear(value);
  await settled(value);
  expect(decide).not.toHaveBeenCalled();
  value.game.connect({ ...connect, maxBodyBytes: 10 });
  hear(value);
  await vi.waitFor(() => expect(value.judge$.get().failure?.policy.code).toBe('context_limit'));
  expect(value.content$.get()?.cursor).toBe(1);
  expect(value.collectedTranscriptionSegments$.get()).toHaveLength(2);
});

test('judge$ shows retry timing only while waiting and clears it on disconnect', async () => {
  vi.useFakeTimers();
  const value = round();
  const throttled = new WordRushRequestError('', {
    code: 'session_rate',
    retryAfterMs: 58000,
    retryLimit: 2,
  });
  const tag = vi.fn().mockRejectedValueOnce(throttled).mockResolvedValue(tags('begin'));
  const judge = vi.fn().mockRejectedValueOnce(throttled);
  begin(value, connection(tag, judge), null);
  hear(value);
  await vi.advanceTimersByTimeAsync(0);
  expect(value.judge$.get()).toMatchObject({
    busy: true,
    retryWait: {
      stage: 'extraction',
      code: 'session_rate',
      retry: 1,
      delayMs: 58000,
      retryAt: Date.now() + 58000,
    },
  });
  expect(JSON.stringify(value.events$.getAll())).not.toContain('session_rate');
  await vi.advanceTimersByTimeAsync(57999);
  expect(tag).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1);
  expect(tag).toHaveBeenCalledTimes(2);
  expect(value.judge$.get().retryWait?.stage).toBe('judging');
  value.game.disconnect();
  expect(value.judge$.get().retryWait).toBeUndefined();
  await vi.advanceTimersByTimeAsync(60000);
  expect(judge).toHaveBeenCalledOnce();
  expect(value.content$.get()?.cursor).toBe(0);
});

test('terminal failures do not retry and a round cannot reset its own history', async () => {
  const value = round();
  const request = vi.fn(async () => {
    throw new WordRushRequestError('Exhausted', { terminal: true, code: 'quota' });
  });
  begin(value, connection(request));
  hear(value);
  await vi.waitFor(() => expect(value.judge$.get().failure?.policy.code).toBe('quota'));
  value.game.retry();
  value.game.sealInput();
  const history = value.events$.getAll();
  begin(value);
  expect(value.events$.getAll()).toEqual(history);
  expect(request).toHaveBeenCalledOnce();
});

test('accepted judgments retain rejections and stable evidence, independently of duplicates and removals', async () => {
  const value = round();
  const connect = connection(
    async () => tags('begin', 'begin', 'begin'),
    async () => ({
      answers: {
        candidate_0: { type: 'noul', noul: 0.99 },
        candidate_1: { type: 'noul', noul: 0.9 },
        candidate_2: { type: 'noul', noul: 0.02 },
        duplicate_0: { type: 'noul', noul: 0 },
        duplicate_1: { type: 'noul', noul: 0 },
        duplicate_2: { type: 'noul', noul: 0 },
      },
    })
  );
  begin(value, connect);
  hear(value, 'skirt pants shoe');
  await settled(value);
  expect(value.content$.get()?.notes.map(note => note.text)).toEqual(['skirt', 'pants']);
  expect(value.content$.get()?.judgments.map(item => item.probability)).toEqual([0.99, 0.9, 0.02]);
  const ids = value.content$.get()!.notes.map(note => note.id);
  hear(value, 'skirt pants shoe');
  await settled(value, 2);
  expect(value.content$.get()?.notes.map(note => note.id)).toEqual(ids);
});

test('a missing tag in a later batch preserves the whole input and skips judging', async () => {
  const value = round();
  const tag = vi.fn().mockResolvedValueOnce(tags('begin')).mockResolvedValueOnce({ answers: {} });
  const judge = vi.fn();
  const connect = connection(tag, judge);
  connect.decisions.maxQuestions = 1;
  begin(value, connect);
  hear(value, 'sea turtle');
  await vi.waitFor(() => expect(value.judge$.get().failure?.policy.code).toBe('decision_format'));
  expect(tag).toHaveBeenCalledTimes(2);
  expect(judge).not.toHaveBeenCalled();
  expect(value.content$.get()).toMatchObject({ cursor: 0, judgments: [], notes: [] });
});

test('semantic duplicates of removed and earlier answers do not score; distinct subtypes do', async () => {
  const value = round();
  const tag = vi
    .fn()
    .mockResolvedValueOnce(tags('begin'))
    .mockResolvedValue(tags('begin', 'begin', 'inside', 'begin', 'inside'));
  const judge = vi
    .fn<Request>()
    .mockResolvedValueOnce({ answers: { candidate_0: { type: 'noul', noul: 1 } } })
    .mockResolvedValueOnce({
      answers: Object.fromEntries(
        [0, 1, 2].flatMap(i => [
          [`candidate_${i}`, { type: 'noul', noul: 0.95 }],
          [`duplicate_${i}`, { type: 'noul', noul: i === 1 ? 0.1 : 0.9 }],
        ])
      ),
    });
  begin(value, connection(tag, judge));
  hear(value, 'shark');
  await settled(value);
  value.game.remove(value.content$.get()!.notes[0]!.id);
  hear(value, 'sharks hammerhead shark hammerhead sharks');
  await settled(value, 2);
  const body = JSON.parse(judge.mock.calls[1]![0].body);
  expect(JSON.parse(body.state).excluded).toEqual(['shark']);
  expect(value.content$.get()?.notes.map(n => n.text)).toEqual(['hammerhead shark']);
  expect(value.content$.get()?.judgments.at(-1)?.duplicateProbability).toBe(0.9);
});

test('long segments preserve complete evidence across the batch boundary', async () => {
  const value = round();
  const request = vi.fn<Request>(async ({ body }) => ({
    answers: Object.fromEntries(
      Object.keys(JSON.parse(body).questions).map(key => [
        key,
        {
          type: 'choice',
          choice: key === 'word_1100' ? 'begin' : key === 'word_1101' ? 'inside' : 'outside',
        },
      ])
    ),
  }));
  begin(value, connection(request));
  const text = `${'um '.repeat(1100)}hammerhead shark`;
  hear(value, text);
  await settled(value);
  const body = JSON.parse(request.mock.calls[0]![0].body);
  expect(JSON.parse(body.state).transcript).toBe(text);
  expect(value.content$.get()?.notes[0]?.evidence).toBe('hammerhead shark');
});
