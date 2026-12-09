import { skipReplay } from '@katakit/core';
import type { TranscriptionSegment } from '@katakit/transcript-ingestion';
import { afterEach, expect, test, vi } from 'vitest';
import { createWordRushRound, type WordRushRound } from '../src/word-rush/round';
import type { FinalizedWord } from '../src/word-rush/transcript';
import type { WordRushConnection } from '../src/wordRushModel';

const connection: WordRushConnection = {
  model: 'test',
  maxBodyBytes: 16384,
  maxOutputTokens: 2048,
  requestCompletion: async () => ({
    choices: [{ finish_reason: 'stop', message: { content: '{"answers":[]}' } }],
  }),
  decisions: { model: 'judge', maxQuestions: 16, requestDecision: async () => ({ answers: {} }) },
};
const rounds: WordRushRound[] = [];
afterEach(() => {
  rounds.splice(0).forEach(round => round.stop());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test('finalized words retain segment identity and text positions without provisional, duplicate or grouped-turn deliveries', async () => {
  vi.useFakeTimers();
  const round = createWordRushRound();
  rounds.push(round);
  const words: FinalizedWord[] = [];
  const subscription = round.words$.subscribe(word => words.push(word));
  const segment: TranscriptionSegment = {
    id: 'mic:one',
    speaker: 'microphone',
    text: "  Seal, seal!\nDon't rush.  ",
    startMs: 10,
    endMs: 120,
  };
  round.ingestTranscriptionSegment(segment);
  round.game.updateProvisional({ text: 'ignored before start', speaker: 'microphone' });
  expect(round.events$.getAll()).toEqual([]);
  round.game.begin({ category: '', seconds: null }, connection);
  round.game.updateProvisional({ text: 'Seal', speaker: 'microphone' });
  round.game.updateProvisional({ text: 'Seal, whale', speaker: 'microphone' });
  expect(words).toEqual([]);
  round.ingestTranscriptionSegment(segment);
  round.ingestTranscriptionSegment({ ...segment, text: 'a retransmission' });
  expect(words.map(({ segmentId, index, text }) => ({ segmentId, index, text }))).toEqual([
    { segmentId: 'mic:one', index: 0, text: 'Seal' },
    { segmentId: 'mic:one', index: 1, text: 'seal' },
    { segmentId: 'mic:one', index: 2, text: "Don't" },
    { segmentId: 'mic:one', index: 3, text: 'rush' },
  ]);
  for (const word of words)
    expect(segment.text.slice(word.startOffset, word.endOffset)).toBe(word.text);
  expect(round.provisionalTranscriptionSegment$.get()).toBeNull();
  expect(round.collectedTranscriptionSegments$.get()).toEqual([segment]);
  round.ingestTranscriptionSegment({ ...segment, id: 'other:one', text: 'whale' });
  expect(words.at(-1)).toEqual({
    segmentId: 'other:one',
    index: 0,
    text: 'whale',
    startOffset: 0,
    endOffset: 5,
  });
  round.game.updateProvisional({ text: 'discard this unfinished text', speaker: 'microphone' });
  round.game.sealInput();
  expect(round.provisionalTranscriptionSegment$.get()?.text).toBe('');
  round.ingestTranscriptionSegment({ ...segment, id: 'late' });
  round.game.updateProvisional({ text: 'late provisional', speaker: 'microphone' });
  await vi.advanceTimersByTimeAsync(1400);
  expect(words).toHaveLength(5);
  expect(round.collectedConversationTurns$.get()).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(0);

  const history = round.events$.getAll();
  const restored = createWordRushRound(history);
  rounds.push(restored);
  const ids = vi.spyOn(crypto, 'randomUUID');
  const timers = vi.spyOn(globalThis, 'setTimeout');
  const replayed: FinalizedWord[] = [];
  const liveOnly = vi.fn();
  const replay = restored.words$.subscribe(word => replayed.push(word));
  const live = restored.words$.pipe(skipReplay()).subscribe(liveOnly);
  expect(replayed).toEqual(words);
  expect(liveOnly).not.toHaveBeenCalled();
  expect(restored.events$.getAll()).toEqual(history);
  expect(ids).not.toHaveBeenCalled();
  expect(timers).not.toHaveBeenCalled();
  subscription.unsubscribe();
  replay.unsubscribe();
  live.unsubscribe();
});

test('shutdown completes a restored pending turn without rejudging or redelivering its words', () => {
  vi.useFakeTimers();
  const original = createWordRushRound();
  rounds.push(original);
  original.game.begin({ category: '', seconds: null }, connection);
  original.ingestTranscriptionSegment({
    id: 'one',
    text: 'seal',
    speaker: 'microphone',
    startMs: 0,
    endMs: 200,
  });
  const history = original.events$.getAll();
  const restored = createWordRushRound(history);
  const words = vi.fn();
  const subscription = restored.words$.pipe(skipReplay()).subscribe(words);
  const board = restored.content$.get();
  const ids = vi.spyOn(crypto, 'randomUUID');
  expect(restored.events$.getAll()).toEqual(history);
  restored.stop();
  expect(restored.events$.getAll().slice(history.length)).toMatchObject([
    { type: 'conversationTurnAdded', text: 'seal', startMs: 0, endMs: 200 },
  ]);
  expect(ids).toHaveBeenCalledOnce();
  expect(restored.content$.get()).toEqual(board);
  expect(restored.judge$.get().busy).toBe(false);
  expect(words).not.toHaveBeenCalled();
  subscription.unsubscribe();
});
