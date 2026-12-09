import { afterEach, expect, test, vi } from 'vitest';
import { createWordRushSession } from '../src/word-rush/session';
import { challengeCategories, challenges, drawChallenge } from '../src/challenges';
import type { WordRushConnection } from '../src/wordRushModel';

const sessions: ReturnType<typeof createWordRushSession>[] = [];
afterEach(() => {
  sessions.splice(0).forEach(session => session.close());
  vi.useRealTimers();
});
const connection = (): WordRushConnection => ({
  model: 'test',
  maxBodyBytes: 16384,
  maxOutputTokens: 2048,
  requestCompletion: async () => ({
    choices: [{ finish_reason: 'stop', message: { content: '{"answers":[]}' } }],
  }),
  decisions: { model: 'judge', maxQuestions: 16, requestDecision: vi.fn() },
});

test('the challenge library has twenty categories of ten unique challenges and never immediately repeats', () => {
  expect(challengeCategories).toHaveLength(20);
  expect(challengeCategories.every(category => category.challenges.length === 10)).toBe(true);
  expect(challenges).toHaveLength(200);
  expect(new Set(challenges.map(challenge => challenge.id)).size).toBe(200);
  expect(new Set(challenges.map(challenge => challenge.prompt)).size).toBe(200);
  expect(
    challenges.every(
      challenge => challenge.judgingRule.trim() && challenge.sampleAnswers.length === 5
    )
  ).toBe(true);
  expect(drawChallenge('animals', 'animals-01', () => 0).id).toBe('animals-02');
});

test('settings and admission survive fresh round runtimes; old input handles cannot write into the next round', async () => {
  vi.useFakeTimers();
  const session = createWordRushSession();
  sessions.push(session);
  expect(session.begin()).toBe(false);
  session.configure({ category: 'animals', seconds: null });
  session.connect(connection());
  expect(session.begin()).toBe(true);
  const first = session.round$.get()!;
  session.ingestSegment({ sourceId: 'mic', id: 'one', text: 'seal', startMs: 12, endMs: 30 });
  await vi.advanceTimersByTimeAsync(0);
  expect(first.collectedTranscriptionSegments$.get()).toEqual([
    { id: 'mic:one', text: 'seal', speaker: 'microphone', startMs: 12, endMs: 30 },
  ]);
  session.flush();
  const history = first.events$.getAll();
  expect(session.begin()).toBe(true);
  const next = session.round$.get()!;
  const stoppedHistory = first.events$.getAll();
  expect(stoppedHistory.slice(history.length)).toMatchObject([
    { type: 'conversationTurnAdded', text: 'seal' },
  ]);
  first.ingestTranscriptionSegment({
    id: 'old',
    text: 'orca',
    speaker: 'microphone',
    startMs: -1,
    endMs: -1,
  });
  first.game.sealInput();
  expect(next.content$.get()).toMatchObject({ seconds: null, phase: 'running' });
  expect(next.content$.get()?.challenge.id).not.toBe(first.content$.get()?.challenge.id);
  expect(first.events$.getAll()).toEqual(stoppedHistory);
  expect(next.collectedTranscriptionSegments$.get()).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
});

test('input sealing does not stop judging, and a busy finished round cannot be replaced accidentally', async () => {
  const session = createWordRushSession();
  sessions.push(session);
  let resolve!: (value: unknown) => void;
  session.connect({
    ...connection(),
    requestCompletion: () =>
      new Promise(_resolve => {
        resolve = _resolve;
      }),
  });
  session.begin();
  session.ingestSegment({ sourceId: 'mic', id: 'one', text: 'seal' });
  expect(session.round$.get()?.collectedTranscriptionSegments$.get()[0]).toMatchObject({
    startMs: -1,
    endMs: -1,
  });
  await vi.waitFor(() => expect(resolve).toBeDefined());
  const first = session.round$.get()!;
  session.flush();
  expect(session.begin()).toBe(false);
  resolve({ choices: [{ finish_reason: 'stop', message: { content: '{"answers":[]}' } }] });
  await vi.waitFor(() => expect(first.judge$.get().busy).toBe(false));
  expect(session.begin()).toBe(true);
});

test('preparing a new round aborts abandoned judging and its late result cannot enter either history', async () => {
  const session = createWordRushSession();
  sessions.push(session);
  let resolve!: (result: unknown) => void;
  let signal!: AbortSignal;
  session.connect({
    ...connection(),
    requestCompletion: input => {
      signal = input.signal;
      return new Promise(_resolve => {
        resolve = _resolve;
      });
    },
  });
  session.begin();
  session.ingestSegment({ sourceId: 'mic', id: 'one', text: 'seal' });
  await vi.waitFor(() => expect(resolve).toBeDefined());
  const old = session.round$.get()!;
  session.flush();
  session.configure({ category: 'animals', seconds: 30 });
  expect(signal.aborted).toBe(true);
  const history = old.events$.getAll();
  session.begin();
  const next = session.round$.get()!;
  resolve({ choices: [{ finish_reason: 'stop', message: { content: '{"answers":[]}' } }] });
  await Promise.resolve();
  expect(old.events$.getAll()).toEqual(history);
  expect(next.content$.get()).toMatchObject({ notes: [], cursor: 0, phase: 'running' });
});
