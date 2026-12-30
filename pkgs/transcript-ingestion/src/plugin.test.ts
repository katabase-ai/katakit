import { EventLogPlugin, type KatakitEvent, makeKatakit } from '@katakit/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { makeTranscriptIngestionPlugin, type TranscriptionSegment } from './index';

const create = (existingEvents: KatakitEvent[] = []) => {
  const transcript = makeTranscriptIngestionPlugin();
  const kit = makeKatakit({ existingEvents, plugins: [transcript.configure({})] });
  return {
    state: kit.getObservables(transcript),
    history: kit.getObservables(EventLogPlugin).events$,
    start: () => {
      const runtime = kit.start();
      return { input: runtime.getMethods(transcript), stop: runtime.stop };
    },
  };
};

const first: TranscriptionSegment = {
  id: 'one',
  text: 'Good',
  speaker: 'mic',
  startMs: 10,
  endMs: 40,
};
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

test('records interim input and clears the current draft on a segment or completed turn', () => {
  const { state, start, history } = create();
  const { input, stop } = start();
  expect(state.pendingConversationTurn$.get()).toBeNull();
  expect(state.provisionalTranscriptionSegment$.get()).toBeNull();
  input.updateProvisionalTranscriptionSegment({ speaker: 'mic', text: 'Go' });
  expect(state.provisionalTranscriptionSegment$.get()?.text).toBe('Go');
  input.ingestTranscriptionSegment(first);
  expect(state.provisionalTranscriptionSegment$.get()).toBeNull();
  input.ingestTranscriptionSegment({
    ...first,
    id: 'two',
    text: 'morning',
    startMs: 50,
    endMs: 90,
  });
  input.updateProvisionalTranscriptionSegment({ speaker: 'mic', text: 'next' });
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(60_000);
  expect(state.collectedConversationTurns$.get()).toEqual([]);
  const pending = { text: 'Good morning', startMs: 10, endMs: 90 };
  expect(state.pendingConversationTurn$.get()).toEqual(pending);
  input.completeTurn();
  expect(state.collectedConversationTurns$.get()).toEqual([{ ...pending, id: expect.any(String) }]);
  expect(state.provisionalTranscriptionSegment$.get()).toBeNull();
  expect(state.pendingConversationTurn$.get()).toBeNull();
  expect(history.getAll().map(e => e.type)).toEqual([
    'provisionalTranscriptionSegmentAdded',
    'transcriptionSegmentAdded',
    'transcriptionSegmentAdded',
    'provisionalTranscriptionSegmentAdded',
    'conversationTurnAdded',
  ]);
  stop();
});

test('empty and repeated boundaries and shutdown cannot duplicate a turn', () => {
  const { start, state, history } = create();
  const { input, stop } = start();
  input.completeTurn();
  input.ingestTranscriptionSegment(first);
  input.completeTurn();
  input.completeTurn();
  stop();
  expect(history.getAll().map(event => event.type)).toEqual([
    'transcriptionSegmentAdded',
    'conversationTurnAdded',
  ]);
  expect(state.pendingConversationTurn$.get()).toBeNull();
});

test('replays completed turns unchanged and finalizes restored pending input on shutdown', () => {
  const live = create();
  const { input, stop } = live.start();
  input.ingestTranscriptionSegment(first);
  input.completeTurn();
  input.ingestTranscriptionSegment({ ...first, id: 'two', text: 'Later' });
  const saved = live.history.getAll();
  const replay = create(saved);
  expect(replay.state.collectedTranscriptionSegments$.get()).toEqual(
    live.state.collectedTranscriptionSegments$.get()
  );
  expect(replay.state.collectedConversationTurns$.get()).toEqual(
    live.state.collectedConversationTurns$.get()
  );
  expect(replay.state.pendingConversationTurn$.get()).toEqual(
    live.state.pendingConversationTurn$.get()
  );
  stop();
  const restored = replay.start();
  vi.advanceTimersByTime(2000);
  expect(replay.history.getAll()).toEqual(saved);
  restored.stop();
  expect(replay.state.collectedConversationTurns$.get()).toMatchObject([
    { text: 'Good' },
    { text: 'Later' },
  ]);
});
