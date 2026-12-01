import { EventLogPlugin, type KatakitEvent, makeKatakit } from '@katakit/core';
import { afterEach, expect, test, vi } from 'vitest';
import { makeTranscriptIngestionPlugin, type TranscriptWarning, type Word } from './index';

const create = (existingEvents: KatakitEvent[] = []) => {
  const warnings: TranscriptWarning[] = [];
  const transcript = makeTranscriptIngestionPlugin({
    onWarning: warning => warnings.push(warning),
  });
  const kit = makeKatakit({ existingEvents, plugins: [transcript.configure({})] });
  return {
    warnings,
    state: kit.getObservables(transcript),
    history: kit.getObservables(EventLogPlugin).events$,
    start: () => kit.start().getMethods(transcript),
  };
};

afterEach(() => vi.useRealTimers());

test('tracks independent unit lifecycles without clearing a newer draft or assembling turns', () => {
  vi.useFakeTimers();
  const { state, start, history } = create();
  const input = start();
  input.addWord({ id: 'w1', text: 'Go' });
  input.addWord({ id: 'w2', text: 'next' });
  input.updateWord({ id: 'w1', text: 'Good' });
  input.finalizeWord({ id: 'w1', text: 'Good' });
  expect(state.words$.get()).toMatchObject([
    { id: 'w1', text: 'Good', status: 'final' },
    { id: 'w2', text: 'next', status: 'provisional' },
  ]);
  vi.advanceTimersByTime(10_000);
  expect(state.turns$.get()).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
  expect(history.getAll().map(e => e.type)).toEqual([
    'wordAdded',
    'wordAdded',
    'wordUpdated',
    'wordFinalized',
  ]);
});

test('supports all nine lifecycle events and final-only input', () => {
  const { state, start } = create();
  const input = start();
  input.addWord({ id: 'w', text: 'a' });
  input.updateWord({ id: 'w', text: 'b' });
  input.finalizeWord({ id: 'w', text: 'c' });
  input.addUtterance({ id: 'u', content: { kind: 'text', text: 'a' } });
  input.updateUtterance({ id: 'u', content: { kind: 'text', text: 'b' } });
  input.finalizeUtterance({ id: 'u', content: { kind: 'text', text: 'c' } });
  input.addTurn({ id: 't', content: { kind: 'text', text: 'a' } });
  input.updateTurn({ id: 't', content: { kind: 'text', text: 'b' } });
  input.finalizeTurn({ id: 't', content: { kind: 'text', text: 'c' } });
  input.finalizeWord({ id: 'word-only', text: 'hello' });
  input.finalizeUtterance({ id: 'utterance-only', content: { kind: 'text', text: 'Hello.' } });
  input.finalizeTurn({ id: 'turn-only', content: { kind: 'text', text: 'Hello.' } });
  for (const units of [state.words$.get(), state.utterances$.get(), state.turns$.get()]) {
    expect(units.map(unit => unit.status)).toEqual(['final', 'final']);
  }
});

test('propagates corrections through composed parents while retaining final status and literal text', () => {
  const { state, start, warnings } = create();
  const input = start();
  input.finalizeWord({ id: 'w1', text: 'Meet ' });
  input.finalizeWord({ id: 'w2', text: 'Tuesday.' });
  input.finalizeUtterance({ id: 'u', content: { kind: 'words', wordIds: ['w1', 'w2'] } });
  input.finalizeTurn({ id: 't', content: { kind: 'utterances', utteranceIds: ['u'] } });
  const before = state.turns$.get();
  input.updateWord({ id: 'w2', text: 'Thursday.' });
  expect(state.utterances$.get()[0]).toMatchObject({ text: 'Meet Thursday.', status: 'final' });
  expect(state.turns$.get()[0]).toMatchObject({ text: 'Meet Thursday.', status: 'final' });
  expect(before[0]?.text).toBe('Meet Tuesday.');
  expect(warnings).toEqual([{ code: 'finalized-unit-corrected', unit: 'word', id: 'w2' }]);
  input.updateTurn({ id: 't', content: { kind: 'text', text: 'A standalone correction.' } });
  input.updateWord({ id: 'w2', text: 'Friday.' });
  expect(state.turns$.get()[0]?.text).toBe('A standalone correction.');
});

test('deduplicates identical snapshots, rejects conflicting adds and unknown updates before recording', () => {
  const { start, history, warnings } = create();
  const input = start();
  const word = { id: 'w', text: 'Hello' };
  expect(input.addWord(word)).toBe(true);
  expect(input.addWord(word)).toBe(false);
  expect(input.updateWord(word)).toBe(false);
  expect(input.finalizeWord(word)).toBe(true);
  expect(input.finalizeWord(word)).toBe(false);
  expect(() => input.addWord({ ...word, text: 'Changed' })).toThrow('Duplicate');
  expect(() => input.updateWord({ id: 'missing', text: 'No' })).toThrow('unknown');
  expect(history.getAll()).toHaveLength(2);
  expect(warnings).toEqual([]);
});

test('records source origins and preserves absent timing and speaker attribution', () => {
  const { state, start, history } = create();
  const input = start();
  const startedAt = new Date('2026-11-30T10:00:00Z');
  const meta = { description: 'Imported interview' };
  input.addAudioSource({ id: 'recording', startedAt, meta });
  startedAt.setFullYear(2000);
  input.finalizeWord({
    id: 'w',
    text: 'Hello',
    audio: { audioSourceId: 'recording', startMs: 500 },
  });
  const source = state.audioSources$.get()[0]!;
  expect(source.startedAt.toISOString()).toBe('2026-11-30T10:00:00.000Z');
  expect(source.meta.description).toBe('Imported interview');
  expect(source.meta).toBe(meta);
  const word = state.words$.get()[0]!;
  expect(new Date(source.startedAt.getTime() + word.audio!.startMs!).toISOString()).toBe(
    '2026-11-30T10:00:00.500Z'
  );
  expect(word.audio?.endMs).toBeUndefined();
  expect(word.speakerId).toBeUndefined();
  expect(() => input.addAudioSource({ id: 'recording', startedAt: new Date(0) })).toThrow(
    'time origin'
  );
  expect(() =>
    input.finalizeWord({ id: 'bad', text: 'No', audio: { audioSourceId: 'unknown' } })
  ).toThrow('Unknown audio source');
  expect(history.getAll()).toHaveLength(2);
});

test('rejects invalid references and audio spans without inventing values', () => {
  const { start, history } = create();
  const input = start();
  input.addAudioSource({ id: 'a', startedAt: new Date(0) });
  for (const offsets of [{ startMs: -1 }, { endMs: Infinity }, { startMs: 10, endMs: 5 }]) {
    expect(() =>
      input.addWord({ id: 'w', text: 'No', audio: { audioSourceId: 'a', ...offsets } })
    ).toThrow(/Audio offsets|audio segment/);
  }
  expect(() =>
    input.addUtterance({ id: 'u', content: { kind: 'words', wordIds: ['missing'] } })
  ).toThrow('Unknown constituent');
  input.finalizeWord({ id: 'w', text: 'Hi' });
  expect(() =>
    input.addUtterance({ id: 'u', content: { kind: 'words', wordIds: ['w', 'w'] } })
  ).toThrow('repeat');
  expect(() =>
    input.addTurn({ id: 't', content: { kind: 'utterances', utteranceIds: ['missing'] } })
  ).toThrow('Unknown constituent');
  expect(history.getAll()).toHaveLength(2);
});

test('full replacement clears omitted metadata and copies constituent arrays', () => {
  const { start, state } = create();
  const input = start();
  input.addWord({ id: 'w', text: 'Hi', speakerId: 'alice' });
  input.updateWord({ id: 'w', text: 'Hello' });
  expect(state.words$.get()[0]?.speakerId).toBeUndefined();
  const wordIds = ['w'];
  input.addUtterance({ id: 'u', content: { kind: 'words', wordIds } });
  wordIds.push('does-not-exist');
  expect(state.utterances$.get()[0]?.text).toBe('Hello');
});

test('replays sources, revisions, final status and compositions before start without warnings or timers', () => {
  vi.useFakeTimers();
  const live = create();
  const input = live.start();
  input.addAudioSource({ id: 'a', startedAt: new Date('2026-11-30T10:00:00Z') });
  const word: Word = { id: 'w', text: 'old', audio: { audioSourceId: 'a', startMs: 0, endMs: 20 } };
  input.finalizeWord(word);
  input.finalizeUtterance({ id: 'u', content: { kind: 'words', wordIds: ['w'] } });
  input.finalizeTurn({ id: 't', content: { kind: 'utterances', utteranceIds: ['u'] } });
  input.updateWord({ ...word, text: 'new' });
  input.addWord({ id: 'pending', text: 'next' });
  const saved = live.history.getAll();
  const replay = create(saved);
  expect(replay.state.state$.get()).toEqual(live.state.state$.get());
  expect(replay.state.turns$.get()).toEqual(live.state.turns$.get());
  expect(replay.warnings).toEqual([]);
  replay.start();
  vi.advanceTimersByTime(10_000);
  expect(vi.getTimerCount()).toBe(0);
  expect(replay.history.getAll()).toEqual(saved);
});
