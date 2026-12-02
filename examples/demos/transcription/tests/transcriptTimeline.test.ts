import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createTranscriptionDemo } from '../src/transcription/createTranscriptionDemo';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('a late final for an earlier segment preserves the newer timed draft', () => {
  const demo = createTranscriptionDemo();
  const first = { sourceId: 'mic', id: 'a', text: 'First', startMs: 0, endMs: 500 };
  const second = { sourceId: 'mic', id: 'b', text: 'Second', startMs: 600, endMs: 1000 };
  demo.updateProvisional(first.text, first);
  demo.updateProvisional(second.text, second);
  demo.ingestSegment(first);
  expect(demo.state$.get().provisional).toBe('Second');
  expect(demo.timeline$.get()[0]!.provisional).toMatchObject({
    id: JSON.stringify(['mic', 'b']),
    text: 'Second',
  });
  demo.ingestSegment(second);
  expect(demo.state$.get().provisional).toBeUndefined();
  expect(demo.timeline$.get()[0]!.provisional).toBeUndefined();
  demo.close();
});

test('timed drafts survive earlier turn completion and replay without starting resources', () => {
  const demo = createTranscriptionDemo();
  demo.ingestSegment({ sourceId: 'mic', id: 'a', text: 'First', startMs: 0, endMs: 500 });
  const segment = { sourceId: 'mic', id: 'b', text: 'Next words', startMs: 600, endMs: 1400 };
  demo.updateProvisional(segment.text, segment);
  const draft = demo.timeline$.get()[0]!.provisional;
  expect(draft).toMatchObject({ id: JSON.stringify(['mic', 'b']), startMs: 600, endMs: 1400 });
  vi.advanceTimersByTime(1400);
  expect(demo.timeline$.get()[0]!.provisional).toEqual(draft);
  expect(demo.state$.get().provisional).toBe(segment.text);
  expect(demo.timeline$.get()[0]!.turns[0]!.pending).toBeUndefined();
  const events = demo.events$.getAll();
  demo.close();
  const replay = createTranscriptionDemo({ initialEvents: events });
  expect(replay.timeline$.get()).toEqual(demo.timeline$.get());
  expect(vi.getTimerCount()).toBe(0);
  replay.ingestSegment(segment);
  expect(replay.timeline$.get()[0]!.provisional).toBeUndefined();
  expect(replay.timeline$.get()[0]!.utterances.at(-1)!.id).toBe(draft!.id);
  replay.updateProvisional('Late revision', segment);
  expect(replay.timeline$.get()[0]!.provisional).toBeUndefined();
  replay.close();
});

test('drafts separate recording clocks without ending a delivery-time turn, and clear on Stop', () => {
  const demo = createTranscriptionDemo();
  demo.ingestSegment({ sourceId: 'first', id: 'a', text: 'First', startMs: 1000, endMs: 2000 });
  const segment = { sourceId: 'second', id: 'a', text: 'Draft', startMs: 0, endMs: 500 };
  demo.updateProvisional(segment.text, segment);
  expect(demo.timeline$.get().map(recording => recording.sourceId)).toEqual(['first', 'second']);
  expect(demo.timeline$.get()[0]!.turns[0]!.pending).toBe(true);
  const recordingId = demo.timeline$.get()[1]!.id;
  demo.ingestSegment(segment);
  expect(demo.timeline$.get()[1]!.id).toBe(recordingId);
  demo.updateProvisional('Third', { ...segment, sourceId: 'third' });
  expect(demo.timeline$.get().at(-1)!.provisional?.text).toBe('Third');
  demo.flush();
  expect(demo.timeline$.get().every(recording => !recording.provisional)).toBe(true);
  demo.close();
  expect(
    demo.timeline$.get().every(recording => recording.turns.every(turn => !turn.pending))
  ).toBe(true);
});

test('missing or invalid draft timing stays text-only and clears any previous timed draft', () => {
  const demo = createTranscriptionDemo();
  const segment = { sourceId: 'mic', id: 'a', text: 'Draft', startMs: 0, endMs: 500 };
  for (const metadata of [
    undefined,
    { ...segment, startMs: undefined },
    { ...segment, endMs: NaN },
    { ...segment, startMs: -1 },
    { ...segment, endMs: -1 },
    { ...segment, id: '' },
  ]) {
    demo.updateProvisional('Timed', segment);
    expect(demo.timeline$.get()[0]!.provisional).toBeTruthy();
    demo.updateProvisional('Untimed', metadata);
    expect(demo.state$.get().provisional).toBe('Untimed');
    expect(demo.timeline$.get()[0]!.provisional).toBeUndefined();
  }
  demo.flush();
  expect(demo.state$.get().provisional).toBe('');
  demo.close();
});

test('one pending turn groups utterances and keeps its plot identity when finalized', () => {
  const demo = createTranscriptionDemo();
  demo.ingestSegment({ sourceId: 'mic', id: 'a', text: 'Hello', startMs: 1000, endMs: 2000 });
  expect(demo.timeline$.get()[0]!.utterances).toHaveLength(1);
  expect(demo.timeline$.get()[0]!.turns[0]!.pending).toBe(true);
  expect(demo.state$.get().completedTurns).toEqual([]);
  const pendingId = demo.timeline$.get()[0]!.turns[0]!.id;
  demo.ingestSegment({ sourceId: 'mic', id: 'b', text: 'world', startMs: 2500, endMs: 3000 });
  const pending = demo.timeline$.get()[0]!;
  expect(pending.utterances).toHaveLength(2);
  expect(pending.turns).toEqual([
    { id: pendingId, text: 'Hello world', startMs: 1000, endMs: 3000, pending: true },
  ]);
  demo.updateProvisional('More');
  expect(demo.timeline$.get()[0]).toBe(pending);
  vi.advanceTimersByTime(1399);
  expect(demo.timeline$.get()[0]!.turns[0]!.pending).toBe(true);
  expect(demo.state$.get().completedTurns).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(demo.timeline$.get()[0]!.turns).toEqual([
    { id: pendingId, text: 'Hello world', startMs: 1000, endMs: 3000 },
  ]);
  expect(pending.turns[0]!.pending).toBe(true);
  demo.close();
});

test('audio clocks stay separate across recordings and replay reconstructs the same intervals', () => {
  const demo = createTranscriptionDemo();
  demo.ingestSegment({ sourceId: 'first', id: 'a', text: 'First', startMs: 1000, endMs: 2000 });
  demo.ingestSegment({ sourceId: 'second', id: 'a', text: 'Second', startMs: 0, endMs: 500 });
  expect(demo.timeline$.get().map(recording => recording.sourceId)).toEqual(['first', 'second']);
  expect(demo.timeline$.get()[0]!.turns[0]!.pending).toBe(true);
  expect(demo.timeline$.get()[1]!.turns[0]!.pending).toBe(true);
  const expected = demo.timeline$.get();
  const events = demo.events$.getAll();
  const replay = createTranscriptionDemo({ initialEvents: events });
  expect(replay.timeline$.get()).toEqual(expected);
  // Restoring the second runtime does not rearm a timer; only the live runtime owns one.
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(5000);
  expect(replay.timeline$.get()).toEqual(expected);
  expect(replay.events$.getAll()).toEqual(events);
  const complete = vi.fn();
  replay.timeline$.subscribe({ complete });
  replay.close();
  expect(complete).toHaveBeenCalledOnce();
  demo.close();
  expect(demo.timeline$.get().map(recording => recording.turns[0]?.pending)).toEqual([
    undefined,
    undefined,
  ]);
  expect(demo.state$.get().completedTurns[0]?.text).toBe('First Second');
});

test('a silence boundary keeps completed intervals and later input starts another turn', () => {
  const demo = createTranscriptionDemo();
  demo.ingestSegment({ sourceId: 'one', id: 'a', text: 'First', startMs: 100, endMs: 200 });
  vi.advanceTimersByTime(1400);
  demo.ingestSegment({ sourceId: 'one', id: 'b', text: 'Second', startMs: 300, endMs: 400 });
  expect(demo.timeline$.get()[0]!.turns.map(turn => Boolean(turn.pending))).toEqual([false, true]);
  vi.advanceTimersByTime(1400);
  expect(demo.timeline$.get()[0]!.turns.map(turn => Boolean(turn.pending))).toEqual([false, false]);
  demo.close();
});

test('overlapping backwards input retains one pending turn and a zero-length point', () => {
  const demo = createTranscriptionDemo();
  demo.ingestSegment({ sourceId: 'one', id: 'a', text: 'First', startMs: 1000, endMs: 2000 });
  demo.ingestSegment({ sourceId: 'one', id: 'b', text: 'Reset', startMs: 0, endMs: 0 });
  expect(demo.timeline$.get()).toHaveLength(1);
  expect(demo.timeline$.get()[0]!.utterances[1]).toMatchObject({ startMs: 0, endMs: 0 });
  expect(demo.timeline$.get()[0]!.turns[0]!.endMs).toBe(2000);
  demo.close();
});

test('overlapping timestamps do not split a turn that ingestion still considers pending', () => {
  const demo = createTranscriptionDemo();
  for (const [id, startMs, endMs] of [
    ['a', 0, 100],
    ['b', 100, 200],
    ['c', 0, 50],
  ] as const) {
    demo.ingestSegment({ sourceId: 'one', id, text: id, startMs, endMs });
  }
  expect(demo.timeline$.get()).toHaveLength(1);
  expect(demo.timeline$.get()[0]!.turns).toHaveLength(1);
  expect(demo.timeline$.get()[0]!.turns[0]).toMatchObject(demo.state$.get().currentTurn!);
  demo.close();
  expect(demo.timeline$.get()[0]!.turns[0]!.text).toBe('a b c');
  expect(demo.timeline$.get()[0]!.turns[0]!.pending).toBeUndefined();
});
