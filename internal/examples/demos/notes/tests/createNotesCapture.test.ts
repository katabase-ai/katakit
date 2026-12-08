import { afterEach, expect, test, vi } from 'vitest';
import { createMicrophoneTranscriber } from '@katakit/transcription/browser';
import { createNotesCapture } from '../src/createNotesCapture';
import type { NotesConnection } from '../src/notesModel';

vi.mock('@katakit/transcription/browser', () => ({ createMicrophoneTranscriber: vi.fn() }));
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

test('unmount aborts inference immediately and keeps input attached through asynchronous drain', async () => {
  vi.useFakeTimers();
  const drained = Promise.withResolvers<void>();
  const stop = vi.fn(() => drained.promise);
  const dispose = vi.fn(async () => {});
  vi.mocked(createMicrophoneTranscriber).mockReturnValue({
    load: vi.fn(),
    start: vi.fn(),
    stop,
    dispose,
  });
  const owner = createNotesCapture({});
  const callbacks = vi.mocked(createMicrophoneTranscriber).mock.calls[0]![0];
  callbacks.onState?.({ phase: 'running' });
  const request = vi.fn<NotesConnection['requestCompletion']>(() => new Promise<unknown>(() => {}));
  owner.runtime.notes.connect({
    model: 'test',
    maxBodyBytes: 16384,
    maxOutputTokens: 1024,
    requestCompletion: request,
  });
  callbacks.onFinal({ sourceId: 'mic', id: 'first', text: 'First thought' });
  await vi.advanceTimersByTimeAsync(1400);
  const closing = owner.close();
  expect(owner.close()).toBe(closing);
  expect(stop).toHaveBeenCalledOnce();
  expect(dispose).not.toHaveBeenCalled();
  expect(request.mock.calls).toHaveLength(1);
  expect(request.mock.calls[0]![0].signal.aborted).toBe(true);
  const replacement = createNotesCapture({});
  callbacks.onFinal({ sourceId: 'mic', id: 'last', text: 'Drained final thought' });
  callbacks.onStop?.();
  drained.resolve();
  await closing;
  expect(dispose).toHaveBeenCalledOnce();
  expect(owner.runtime.pendingTurns$.get().map(turn => turn.text)).toEqual([
    'First thought',
    'Drained final thought',
  ]);
  expect(replacement.runtime.events$.getAll()).toEqual([]);
  expect(request).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
  await replacement.close();
});

test('failed disposal still closes the runtime and rejects to its owner', async () => {
  vi.useFakeTimers();
  vi.mocked(createMicrophoneTranscriber).mockReturnValue({
    load: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    dispose: vi.fn(async () => {
      throw new Error('drain failed');
    }),
  });
  const owner = createNotesCapture({});
  owner.runtime.ingestSegment({ sourceId: 'mic', id: 'one', text: 'Retain delivered input' });
  await expect(owner.close()).rejects.toThrow('drain failed');
  expect(owner.runtime.pendingTurns$.get()).toMatchObject([{ text: 'Retain delivered input' }]);
  expect(vi.getTimerCount()).toBe(0);
});

test('closing during microphone permission cancels immediately without waiting for start', async () => {
  const start = vi.fn(() => new Promise<void>(() => {}));
  const dispose = vi.fn(async () => {});
  const stop = vi.fn();
  vi.mocked(createMicrophoneTranscriber).mockReturnValue({ load: vi.fn(), start, stop, dispose });
  const owner = createNotesCapture({});
  void owner.toggle();
  vi.mocked(createMicrophoneTranscriber).mock.calls[0]![0].onState?.({ phase: 'starting' });
  await owner.close();
  expect(dispose).toHaveBeenCalledOnce();
  expect(stop).not.toHaveBeenCalled();
});
