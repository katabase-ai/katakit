import { afterEach, expect, test, vi } from 'vitest';
import { createNotesCapture } from '../src/createNotesCapture';
import type { NotesConnection } from '../src/notesModel';

afterEach(() => vi.useRealTimers());

test('pause clears drafts, keeps delivered words, and ignores speech until a new recording', () => {
  vi.useFakeTimers();
  const capture = createNotesCapture();
  const segment = { text: 'Delivered words', startMs: 200, endMs: 900 };
  capture.start();
  capture.segment(segment);
  capture.provisionalSegment({ text: 'unfinished' });
  capture.stop();
  const paused = capture.runtime.events$.getAll();
  capture.segment({ ...segment, text: 'late result' });
  capture.provisionalSegment({ text: 'late draft' });
  expect(capture.runtime.events$.getAll()).toEqual(paused);
  expect(paused.at(-1)).toMatchObject({ type: 'provisionalTranscriptionSegmentAdded', text: '' });
  capture.turnEnd();
  capture.start();
  capture.segment({ ...segment, text: 'Next recording' });
  capture.close();
  expect(capture.runtime.pendingTurns$.get().map(turn => turn.text)).toEqual([
    'Delivered words',
    'Next recording',
  ]);
});

test('close aborts inference, preserves accepted input, and ignores a late permission grant', async () => {
  vi.useFakeTimers();
  const capture = createNotesCapture();
  const request = vi.fn<NotesConnection['requestCompletion']>(() => new Promise(() => {}));
  capture.runtime.notes.connect({
    model: 'test',
    maxBodyBytes: 16384,
    maxOutputTokens: 1024,
    requestCompletion: request,
  });
  capture.start();
  capture.segment({ text: 'First thought', startMs: 0, endMs: 500 });
  capture.turnEnd();
  await vi.advanceTimersByTimeAsync(0);
  capture.segment({ text: 'Last accepted thought', startMs: 2000, endMs: 2500 });
  capture.close();
  expect(request.mock.calls[0]![0].signal.aborted).toBe(true);
  expect(capture.runtime.pendingTurns$.get().at(-1)?.text).toBe('Last accepted thought');
  const history = capture.runtime.events$.getAll();
  capture.start();
  capture.segment({ text: 'Late', startMs: 3000, endMs: 3300 });
  capture.close();
  expect(capture.runtime.events$.getAll()).toEqual(history);
  expect(vi.getTimerCount()).toBe(0);
});
