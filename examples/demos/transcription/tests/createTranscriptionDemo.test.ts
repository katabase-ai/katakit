import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createTranscriptionDemo } from '../src/transcription/createTranscriptionDemo';
import type { Utterance } from '@katakit/transcript-ingestion';

const source = { id: 'recording-one', startedAt: new Date('2026-11-30T10:00:00Z') };
const unit = (id: string, text: string, startMs?: number, endMs?: number): Utterance => ({
  id,
  content: { kind: 'text', text },
  audio: { audioSourceId: source.id, startMs, endMs },
});
const create = () => {
  const demo = createTranscriptionDemo();
  demo.callbacks.onAudioSource(source);
  return demo;
};
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test('restores completed, pending and provisional content without IDs, timers or new facts', () => {
  const live = create();
  live.callbacks.onUtteranceFinalized(unit('one', 'Hello', 10, 100));
  live.callbacks.onUtteranceFinalized(unit('two', 'world', 100, 200));
  vi.advanceTimersByTime(1400);
  expect(live.state$.get().completedTurns).toMatchObject([
    { text: 'Hello world', startMs: 10, endMs: 200 },
  ]);
  live.callbacks.onUtteranceFinalized(unit('three', 'Still here', 300, 400));
  live.callbacks.onUtteranceAdded(unit('four', 'thinking'));
  const expected = live.state$.get();
  const saved = live.events$.getAll();
  live.close();
  expect(vi.getTimerCount()).toBe(0);
  const uuid = vi.spyOn(crypto, 'randomUUID');
  const timer = vi.spyOn(globalThis, 'setTimeout');
  const replay = createTranscriptionDemo({ initialEvents: saved });
  expect(replay.state$.get()).toEqual(expected);
  vi.advanceTimersByTime(10_000);
  expect(replay.events$.getAll()).toEqual(saved);
  replay.close();
  expect(uuid).not.toHaveBeenCalled();
  expect(timer).not.toHaveBeenCalled();
});

test('deduplicates replayed snapshots and records a distinct source boundary', () => {
  const live = create();
  const first = unit('one', 'Hello');
  live.callbacks.onUtteranceFinalized(first);
  live.close();
  const replay = createTranscriptionDemo({ initialEvents: live.events$.getAll() });
  const length = replay.events$.getAll().length;
  replay.callbacks.onUtteranceFinalized(first);
  expect(replay.events$.getAll()).toHaveLength(length);
  expect(vi.getTimerCount()).toBe(0);
  replay.callbacks.onAudioSource({ id: 'next', startedAt: new Date(100) });
  replay.callbacks.onUtteranceFinalized({
    ...first,
    id: 'next/one',
    audio: { audioSourceId: 'next' },
    content: { kind: 'text', text: 'New recording' },
  });
  expect(replay.state$.get().completedTurns).toMatchObject([{ text: 'Hello' }]);
  replay.flush();
  const history = replay.events$.getAll();
  replay.flush();
  expect(replay.events$.getAll()).toEqual(history);
  expect(replay.state$.get().completedTurns.map(turn => turn.text)).toEqual([
    'Hello',
    'New recording',
  ]);
  replay.close();
});

test('keeps absent timestamps unknown through live assembly and replay', () => {
  const live = create();
  live.callbacks.onUtteranceFinalized(unit('one', 'Unknown time'));
  live.flush();
  const turn = live.state$.get().completedTurns[0]!;
  expect(turn.startMs).toBeUndefined();
  expect(turn.endMs).toBeUndefined();
  expect(turn.speakerId).toBeUndefined();
  const replay = createTranscriptionDemo({ initialEvents: live.events$.getAll() });
  expect(replay.state$.get()).toEqual(live.state$.get());
  live.close();
  replay.close();
});

test('close cancels policy work, completes the view, and ignores late input', () => {
  const demo = create();
  const complete = vi.fn();
  demo.state$.subscribe({ complete });
  demo.callbacks.onUtteranceFinalized(unit('one', 'Hello'));
  expect(vi.getTimerCount()).toBe(1);
  const state = demo.state$.get();
  const history = demo.events$.getAll();
  demo.close();
  demo.close();
  demo.callbacks.onUtteranceFinalized(unit('late', 'Late'));
  demo.callbacks.onUtteranceAdded(unit('draft', 'Late draft'));
  demo.flush();
  vi.advanceTimersByTime(2000);
  expect(complete).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
  expect(demo.state$.get()).toEqual(state);
  expect(demo.events$.getAll()).toEqual(history);
});

test('drain finalizes the same identified draft; flushing cannot invent provider finality', () => {
  const demo = create();
  demo.callbacks.onUtteranceAdded(unit('one', 'draft'));
  demo.flush();
  expect(demo.state$.get().provisional).toBe('draft');
  demo.callbacks.onUtteranceFinalized(unit('one', 'Hello'));
  demo.flush();
  expect(demo.state$.get().completedTurns).toMatchObject([{ text: 'Hello' }]);
  expect(demo.state$.get().provisional).toBeUndefined();
  expect(demo.state$.get().currentTurn).toBeUndefined();
  demo.close();
});

test('word batches remain words until the selected acoustic-gap or drain boundary', () => {
  const demo = create();
  demo.callbacks.onWordFinalized({
    id: 'w1',
    text: 'Hello',
    audio: { audioSourceId: source.id, startMs: 0, endMs: 100 },
  });
  vi.advanceTimersByTime(10_000);
  expect(demo.state$.get().completedTurns).toEqual([]);
  expect(demo.state$.get().provisional).toBe('Hello');
  demo.callbacks.onWordFinalized({
    id: 'w2',
    text: ' world',
    audio: { audioSourceId: source.id, startMs: 120, endMs: 200 },
  });
  demo.flush();
  expect(demo.state$.get().completedTurns).toMatchObject([{ text: 'Hello world' }]);
  demo.close();
});

test('rejects malformed evidence before writing a partial event', () => {
  const demo = create();
  const history = demo.events$.getAll();
  expect(() => demo.callbacks.onUtteranceFinalized(unit('one', 'Invalid', NaN))).toThrow(
    'Audio offsets'
  );
  expect(() => demo.callbacks.onUtteranceFinalized(unit('one', 'Invalid', 100, 0))).toThrow(
    'cannot end before'
  );
  expect(demo.events$.getAll()).toEqual(history);
  expect(vi.getTimerCount()).toBe(0);
  demo.close();
});
