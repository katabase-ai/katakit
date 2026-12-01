import { afterEach, expect, test, vi } from 'vitest';
import { createTranscriptSession, type Utterance, type Word } from './index';

afterEach(() => vi.useRealTimers());
const create = () => {
  const session = createTranscriptSession({
    assembly: { wordGapMs: 500, turnDeliveryGapMs: 1000 },
  });
  session.callbacks.onAudioSource({ id: 'a', startedAt: new Date(0) });
  return session;
};
const word = (id: string, text: string, startMs: number, endMs: number): Word => ({
  id,
  text,
  audio: { audioSourceId: 'a', startMs, endMs },
});
const utterance = (id: string, text: string): Utterance => ({
  id,
  content: { kind: 'text', text },
});

test('subscribers attached after the policy see constituent state before nested composition events', () => {
  vi.useFakeTimers();
  const session = create();
  const snapshots: string[][] = [];
  const subscription = session.views.turns$.subscribe(turns =>
    snapshots.push(turns.map(turn => turn.text))
  );
  session.callbacks.onUtteranceFinalized(utterance('u', 'Hello'));
  expect(snapshots.at(-1)).toEqual(['Hello']);
  session.flush();
  expect(session.views.turns$.get()[0]?.status).toBe('final');
  subscription.unsubscribe();
  session.close();
});

test('word gaps and explicit drain establish utterances, never processing chunk delivery', () => {
  vi.useFakeTimers();
  const session = create();
  session.callbacks.onWordFinalized(word('w1', 'Hello', 0, 100));
  vi.advanceTimersByTime(5000);
  expect(session.views.utterances$.get()[0]?.status).toBe('provisional');
  expect(session.views.turns$.get()).toEqual([]);
  session.callbacks.onWordFinalized(word('w2', ' there.', 150, 250));
  session.callbacks.onWordFinalized(word('w3', 'Later.', 1000, 1100));
  expect(session.views.utterances$.get().map(u => [u.text, u.status])).toEqual([
    ['Hello there.', 'final'],
    ['Later.', 'provisional'],
  ]);
  session.flush();
  expect(session.views.turns$.get()[0]).toMatchObject({
    text: 'Hello there. Later.',
    status: 'final',
  });
  session.close();
  expect(vi.getTimerCount()).toBe(0);
});

test('explicit delivery policy waits for final provider utterances and drains at most once', () => {
  vi.useFakeTimers();
  const session = create();
  session.callbacks.onUtteranceFinalized(utterance('u1', 'Good'));
  vi.advanceTimersByTime(900);
  session.callbacks.onUtteranceAdded(utterance('u2', 'mor'));
  vi.advanceTimersByTime(5000);
  expect(session.views.turns$.get()[0]?.status).toBe('provisional');
  session.callbacks.onUtteranceFinalized(utterance('u2', 'morning'));
  vi.advanceTimersByTime(1000);
  expect(session.views.turns$.get()[0]).toMatchObject({ text: 'Good morning', status: 'final' });
  const length = session.events$.getAll().length;
  session.flush();
  session.flush();
  expect(session.events$.getAll()).toHaveLength(length);
  session.close();
});

test('correction to a finalized utterance does not strand its pending turn', () => {
  vi.useFakeTimers();
  const session = create();
  session.callbacks.onUtteranceFinalized(utterance('u', 'Good'));
  vi.advanceTimersByTime(500);
  session.callbacks.onUtteranceUpdated(utterance('u', 'Great'));
  expect(session.views.turns$.get()[0]).toMatchObject({ text: 'Great', status: 'provisional' });
  vi.advanceTimersByTime(500);
  expect(session.views.turns$.get()[0]).toMatchObject({ text: 'Great', status: 'final' });
  session.close();
});

test('attachment on restored history does not run policy or timers; explicit flush can resume pending units', () => {
  vi.useFakeTimers();
  const live = create();
  live.callbacks.onWordFinalized(word('w', 'Hello', 0, 100));
  const history = live.events$.getAll();
  live.close();
  const replay = createTranscriptSession({
    initialEvents: history,
    assembly: { wordGapMs: 500, turnDeliveryGapMs: 1000 },
  });
  expect(replay.views.state$.get()).toEqual(live.views.state$.get());
  vi.advanceTimersByTime(10000);
  expect(replay.events$.getAll()).toEqual(history);
  replay.flush();
  expect(replay.views.turns$.get()[0]).toMatchObject({ text: 'Hello', status: 'final' });
  replay.close();
});

test('closed sessions ignore late callbacks without finalizing pending speech', () => {
  vi.useFakeTimers();
  const session = create();
  session.callbacks.onUtteranceFinalized(utterance('u', 'Hello'));
  session.close();
  const history = session.events$.getAll();
  session.callbacks.onUtteranceFinalized(utterance('late', 'No'));
  session.flush();
  vi.advanceTimersByTime(10000);
  expect(session.events$.getAll()).toEqual(history);
  expect(session.views.turns$.get()[0]?.status).toBe('provisional');
  expect(vi.getTimerCount()).toBe(0);
});
