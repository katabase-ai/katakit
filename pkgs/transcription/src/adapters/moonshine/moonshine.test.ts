import { expose } from 'comlink';
import { expect, it, vi } from 'vitest';
import { moonshine, type MoonshineWorkerMessage } from './moonshine';
import type { MoonshineWorkerApi } from './moonshine.worker';

it('sends ordered commands with the original sample rates and routes worker events by type', async ({
  onTestFinished,
}) => {
  const { port1, port2 } = new MessageChannel();
  const terminate = vi.fn(() => port1.close());
  vi.doMock('./moonshine.worker?worker&inline', () => ({
    default: class {
      constructor() {
        return Object.assign(port1, { terminate });
      }
    },
  }));
  onTestFinished(() => {
    vi.doUnmock('./moonshine.worker?worker&inline');
    port1.close();
    port2.close();
  });

  const send = (message: MoonshineWorkerMessage) => port2.postMessage(message);
  let releaseChunk!: () => void;
  const chunk = new Promise<void>(resolve => {
    releaseChunk = resolve;
  });
  const api = {
    loadTranscriber: vi.fn(async () => {
      send({ workerMessage: true, type: 'loading', loaded: 1, total: 2 });
    }),
    addAudioChunk: vi.fn<MoonshineWorkerApi['addAudioChunk']>(() => chunk),
    stop: vi.fn(async () => {
      send({ workerMessage: true, type: 'segment', text: 'Hi.', startMs: 500, endMs: 1250 });
    }),
  } satisfies MoonshineWorkerApi;
  expose(api, port2);

  const transcriber = moonshine({ arch: 'small' });
  const events: string[] = [];
  transcriber.emitter.on('*', type => events.push(type));
  const loading = vi.fn();
  const provisional = vi.fn();
  const segment = vi.fn();
  const onError = vi.fn();
  transcriber.emitter.on('loading', loading);
  transcriber.emitter.on('provisionalSegment', provisional);
  transcriber.emitter.on('segment', segment);
  transcriber.emitter.on('error', onError);
  const first = new Float32Array([0.25]);
  const second = new Float32Array([-0.5]);
  await transcriber.start();
  expect(api.loadTranscriber).toHaveBeenCalledWith(4);
  expect(loading).toHaveBeenCalledWith({ loaded: 1, total: 2 });
  transcriber.addAudioChunk(first, 48_000);
  transcriber.addAudioChunk(second, 16_000);
  send({ workerMessage: true, type: 'provisionalSegment', text: 'Hi' });
  send({ workerMessage: true, type: 'error', error: new Error('Recognition failed') });
  const draining = transcriber.stop();
  await vi.waitFor(() => expect(api.addAudioChunk).toHaveBeenCalledOnce());
  expect(api.stop).not.toHaveBeenCalled();
  releaseChunk();
  await draining;
  expect(events).toEqual(['loading', 'provisionalSegment', 'error', 'segment']);
  expect(api.addAudioChunk.mock.calls).toEqual([
    [first, 48_000],
    [second, 16_000],
  ]);
  expect(api.stop).toHaveBeenCalledOnce();
  expect(provisional).toHaveBeenCalledWith({ text: 'Hi' });
  expect(onError).toHaveBeenCalledWith({ error: new Error('Recognition failed') });
  expect(segment).toHaveBeenCalledWith({ text: 'Hi.', startMs: 500, endMs: 1250 });
  expect(terminate).toHaveBeenCalledOnce();
  expect(terminate).toHaveBeenCalledAfter(segment);
  await transcriber.stop();
  expect(terminate).toHaveBeenCalledOnce();
});

it('cancels model loading without waiting for a pending download or leaking the worker', async ({
  onTestFinished,
}) => {
  const { port1, port2 } = new MessageChannel();
  const terminate = vi.fn(() => port1.close());
  vi.doMock('./moonshine.worker?worker&inline', () => ({
    default: class {
      constructor() {
        return Object.assign(port1, { terminate });
      }
    },
  }));
  onTestFinished(() => {
    vi.doUnmock('./moonshine.worker?worker&inline');
    port1.close();
    port2.close();
  });
  expose(
    {
      loadTranscriber: () => new Promise<void>(() => {}),
      addAudioChunk: () => {},
      stop: vi.fn(),
    } satisfies MoonshineWorkerApi,
    port2
  );
  const transcriber = moonshine({ arch: 'small' });
  const loading = transcriber.start();
  await vi.waitFor(() => expect(port1.onmessage).toBeTruthy());
  await transcriber.stop();
  await expect(loading).rejects.toMatchObject({ name: 'AbortError' });
  expect(terminate).toHaveBeenCalledOnce();
  await expect(transcriber.start()).rejects.toMatchObject({ name: 'AbortError' });
});
