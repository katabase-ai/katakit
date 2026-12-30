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
const completion = (text: string, evidence = text) => ({
  choices: [
    {
      finish_reason: 'stop',
      message: { content: JSON.stringify({ answers: [{ text, evidence }] }) },
    },
  ],
});
const connection = (
  requestCompletion: WordRushConnection['requestCompletion'] = async () => completion('seal')
): WordRushConnection => ({
  model: 'test',
  maxBodyBytes: 16384,
  maxOutputTokens: 2048,
  requestCompletion,
  decisions: {
    model: 'judge',
    maxQuestions: 16,
    requestDecision: async ({ body }) => ({
      answers: Object.fromEntries(
        Object.keys(JSON.parse(body).questions).map(key => [key, { type: 'noul', noul: 1 }])
      ),
    }),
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
  const request = vi.fn(async () => completion('seal'));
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
    .mockResolvedValue(completion('orca'));
  begin(value, connection(request));
  hear(value, 'seal', 'mic:one');
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  hear(value, 'seal', 'mic:one');
  hear(value, 'orca', 'mic:two');
  expect(request).toHaveBeenCalledOnce();
  resolve(completion('seal'));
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
    .mockResolvedValueOnce(completion('seal'))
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
  resolve(completion('seal'));
  await settled(value, 2);
  expect(value.content$.get()).toMatchObject({ notes: [], removed: ['seal'] });
});

test('malformed evidence pauses without consuming input; retry handles every retained arrival', async () => {
  const value = round();
  const request = vi
    .fn()
    .mockResolvedValueOnce(completion('seal', 'invented'))
    .mockResolvedValue(completion('seal'));
  begin(value, connection(request));
  hear(value);
  await vi.waitFor(() => expect(value.judge$.get().failure).toBeDefined());
  expect(value.game.failedResponse()).toBe(JSON.stringify(completion('seal', 'invented'), null, 2));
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
    const connect = connection();
    connect.decisions.requestDecision = async () => ({ answers });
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
  resolve(completion('orca'));
  await Promise.resolve();
  expect(value.content$.get()?.notes.map(note => note.text)).toEqual(['seal']);
});

test('stopping aborts requests, releases the deadline and rejects late decisions', async () => {
  vi.useFakeTimers();
  const value = createWordRushRound();
  let resolve!: (result: unknown) => void;
  let signal!: AbortSignal;
  const connect = connection();
  connect.decisions.requestDecision = input => {
    signal = input.signal;
    return new Promise(_resolve => {
      resolve = _resolve;
    });
  };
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

test('empty extraction advances without a decision call; oversize input is retained', async () => {
  const value = round();
  const connect = connection(async () => ({
    choices: [{ finish_reason: 'stop', message: { content: '{"answers":[]}' } }],
  }));
  const decide = vi.fn();
  connect.decisions.requestDecision = decide;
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
  const connect = connection(async () => ({
    choices: [
      {
        finish_reason: 'stop',
        message: {
          content: JSON.stringify({
            answers: ['skirt', 'pants', 'shoe'].map(text => ({ text, evidence: text })),
          }),
        },
      },
    ],
  }));
  connect.decisions.requestDecision = async () => ({
    answers: {
      candidate_0: { type: 'noul', noul: 0.99 },
      candidate_1: { type: 'noul', noul: 0.9 },
      candidate_2: { type: 'noul', noul: 0.02 },
    },
  });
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

test('long segments preserve complete evidence across the batch boundary', async () => {
  const value = round();
  const request = vi.fn<WordRushConnection['requestCompletion']>(async () =>
    completion('Hammerhead shark', 'hammerhead shark')
  );
  begin(value, connection(request));
  const text = `${'um '.repeat(1100)}hammerhead shark`;
  hear(value, text);
  await settled(value);
  const body = JSON.parse(request.mock.calls[0]![0].body);
  expect(JSON.parse(body.messages[1].content).newTranscript).toBe(text);
  expect(value.content$.get()?.notes[0]?.evidence).toBe('hammerhead shark');
});
