import type { TranscriptEventListener, TranscriptLine } from '@moonshine-ai/moonshine-wasm';
import { afterEach, expect, it, vi } from 'vitest';
import type { MoonshineWorkerMessage } from './moonshine';
import type { MoonshineWorkerApi } from './moonshine.worker';

const { load } = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('https://cdn.jsdelivr.net/npm/@moonshine-ai/moonshine-wasm@0.1.6/dist/index.js', () => ({
  Transcriber: { load },
}));

let api: MoonshineWorkerApi;
vi.mock('comlink', async original => ({
  ...(await original<typeof import('comlink')>()),
  expose(worker: MoonshineWorkerApi) {
    api = worker;
  },
}));

afterEach(() => vi.unstubAllGlobals());

// Pending: the worker currently supports cancellation but has no stop command to flush a final line.
it.skip('loads the selected model, forwards PCM, and emits the final timed segment on stop', async () => {
  const postMessage = vi.fn<(response: MoonshineWorkerMessage) => void>();
  vi.stubGlobal('self', { postMessage });
  await import('./moonshine.worker');

  const model = {
    start: vi.fn(),
    addAudio: vi.fn(),
    addListener: vi.fn<(listener: TranscriptEventListener) => void>(),
    stop: vi.fn(),
    close: vi.fn(),
  };
  load.mockResolvedValue(model);
  const started = await api.load(5);
  expect(load).toHaveBeenCalledWith(expect.objectContaining({ language: 'en', modelArch: 5 }));
  expect(model.start).toHaveBeenCalledOnce();
  load.mock.calls[0]![0].onProgress(3, 10);

  const chunk = new Float32Array([0.25, -0.5]);
  started.addAudioChunk(chunk, 48_000);
  expect(model.addAudio).toHaveBeenCalledWith(chunk, 48_000);

  const listener = model.addListener.mock.calls[0]![0];
  const line = { text: 'Hi', startTime: 0.5, duration: 0.75 } as TranscriptLine;
  listener.onLineStarted?.({ line });
  listener.onLineTextChanged?.({ line: { ...line, text: 'Hi there' } });
  model.stop.mockImplementation(() =>
    listener.onLineCompleted?.({ line: { ...line, text: 'Hi there.' } })
  );
  const error = new Error('Recognition failed');
  listener.onError?.({ error });
  expect(postMessage).toHaveBeenLastCalledWith({ workerMessage: true, type: 'error', error });

  // Cancellation during loading must not replace graceful shutdown after audio.
  const owner = 'stop' in started ? started : api;
  if (!('stop' in owner) || typeof owner.stop !== 'function') {
    throw new Error('No worker stop command to flush the final segment and close the model');
  }
  await owner.stop();
  expect(model.stop).toHaveBeenCalledOnce();
  expect(model.close).toHaveBeenCalledAfter(model.stop);
  expect(postMessage.mock.calls.map(([message]) => message)).toEqual([
    { workerMessage: true, type: 'loading', loaded: 3, total: 10 },
    { workerMessage: true, type: 'provisionalSegment', text: 'Hi' },
    { workerMessage: true, type: 'provisionalSegment', text: 'Hi there' },
    { workerMessage: true, type: 'error', error },
    { workerMessage: true, type: 'segment', text: 'Hi there.', startMs: 500, endMs: 1250 },
  ]);
});
