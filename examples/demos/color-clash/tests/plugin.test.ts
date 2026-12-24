import { EventLogPlugin, makeKatakit, type KatakitEvent } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { afterEach, expect, test, vi } from 'vitest';
import { ColorClashPlugin } from '../src/color-clash/plugin';

const TranscriptIngestionPlugin = makeTranscriptIngestionPlugin();
const create = (existingEvents: KatakitEvent[] = []) =>
  makeKatakit({
    existingEvents,
    plugins: [
      TranscriptIngestionPlugin.configure({}),
      ColorClashPlugin.configure({ TranscriptIngestionPlugin }),
    ],
  });

afterEach(() => {
  vi.useRealTimers();
});

test('spoken colors record misses and matches; the complete history restores the game before start', async () => {
  vi.useFakeTimers({ now: 0 });
  const kit = create();
  const { game$ } = kit.getObservables(ColorClashPlugin);
  expect(game$.get()).toBeNull();
  const running = kit.start();
  const speech = running.getMethods(TranscriptIngestionPlugin);
  const first = game$.get();
  if (first?.phase !== 'playing') throw new Error('Expected a new round');
  expect(first).toMatchObject({ deadline: 20000, score: 0, currentWordMistakeCount: 0 });
  expect(first.target.word).not.toBe(first.target.ink);

  speech.updateProvisionalTranscriptionSegment({
    text: `say ${first.target.word}!`,
    speaker: 'microphone',
  });
  await vi.advanceTimersByTimeAsync(0);
  expect(game$.get()).toMatchObject({ target: first.target, score: 0, currentWordMistakeCount: 1 });
  speech.ingestTranscriptionSegment({
    id: 'answer',
    text: first.target.ink.toUpperCase(),
    speaker: 'microphone',
    startMs: 0,
    endMs: 200,
  });
  await vi.advanceTimersByTimeAsync(0);
  expect(game$.get()).toMatchObject({
    score: 1,
    currentWordMistakeCount: 0,
    previousTarget: first.target,
    target: { sequence: first.target.sequence + 1 },
  });
  const history = running.getObservables(EventLogPlugin).events$;
  expect(history.getAll().map(event => event.type)).toEqual([
    'gameStarted',
    'provisionalTranscriptionSegmentAdded',
    'targetMissed',
    'transcriptionSegmentAdded',
    'targetMatched',
  ]);
  const restored = create(history.getAll());
  expect(restored.getObservables(ColorClashPlugin).game$.get()).toEqual(game$.get());
  expect(restored.getObservables(EventLogPlugin).events$.getAll()).toEqual(history.getAll());

  vi.advanceTimersByTime(19999);
  expect(game$.get()?.phase).toBe('playing');
  vi.advanceTimersByTime(1);
  expect(game$.get()).toEqual({ phase: 'finished', score: 1 });
  expect(history.getAll().at(-1)).toMatchObject({ type: 'gameEnded', reason: 'deadlineReached' });
  speech.updateProvisionalTranscriptionSegment({ text: first.target.ink, speaker: 'microphone' });
  await vi.advanceTimersByTimeAsync(0);
  expect(history.getAll().at(-1)?.type).toBe('provisionalTranscriptionSegmentAdded');
  expect(game$.get()).toEqual({ phase: 'finished', score: 1 });
  running.stop();
});

test('a multiword draft and its Vosk word finals score each answer only once', async () => {
  vi.useFakeTimers();
  const running = create().start();
  const speech = running.getMethods(TranscriptIngestionPlugin);
  const history = running.getObservables(EventLogPlugin).events$;
  const answers = () =>
    history
      .getAll()
      .filter(event => event.type === 'targetMatched' || event.type === 'targetMissed');
  const words = ['red', 'green', 'blue'];
  speech.updateProvisionalTranscriptionSegment({ text: words.join(' '), speaker: 'microphone' });
  await vi.advanceTimersByTimeAsync(0);
  expect(answers()).toHaveLength(3);
  for (const [index, text] of words.entries()) {
    speech.ingestTranscriptionSegment({
      id: `${index}`,
      text,
      speaker: 'microphone',
      startMs: 100 * index,
      endMs: 100 * (index + 1),
    });
  }
  await vi.advanceTimersByTimeAsync(0);
  expect(answers()).toHaveLength(3);
  speech.ingestTranscriptionSegment({
    id: 'next',
    text: 'red',
    speaker: 'microphone',
    startMs: 500,
    endMs: 600,
  });
  await vi.advanceTimersByTimeAsync(0);
  expect(answers()).toHaveLength(4);
  running.stop();
});

test('ending capture early records the reason once and shutdown cancels the deadline', () => {
  vi.useFakeTimers();
  const running = create().start();
  const game = running.getMethods(ColorClashPlugin);
  game.endRound('captureStopped');
  game.endRound('captureStopped');
  running.stop();
  expect(vi.getTimerCount()).toBe(0);
  expect(running.getObservables(EventLogPlugin).events$.getAll()).toMatchObject([
    { type: 'gameStarted' },
    { type: 'gameEnded', reason: 'captureStopped' },
  ]);
});
