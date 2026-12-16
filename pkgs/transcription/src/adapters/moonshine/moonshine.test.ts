import { expose, proxy } from 'comlink';
import { afterEach, expect, it, vi } from 'vitest';
import { moonshine, type MoonshineWorkerMessage } from './moonshine';
import type { MoonshineWorkerApi } from './moonshine.worker';

afterEach(() => vi.doUnmock('./moonshine.worker?worker&inline'));

it('does not construct a worker when cancelled during import', async () => {
  const constructed = vi.fn();
  vi.doMock('./moonshine.worker?worker&inline', () => ({ default: constructed }));
  const controller = new AbortController();
  const pending = moonshine({ arch: 'tiny' }).create().start(controller.signal);
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  expect(constructed).not.toHaveBeenCalled();
});

const setup = (load: MoonshineWorkerApi['load']) => {
  const { port1, port2 } = new MessageChannel();
  const terminate = vi.fn(() => port1.close());
  vi.doMock('./moonshine.worker?worker&inline', () => ({
    default: class {
      constructor() {
        return Object.assign(port1, { terminate });
      }
    },
  }));
  expose({ load }, port2);
  const controller = new AbortController();
  const session = moonshine({ arch: 'small' }).create();
  const send = (message: MoonshineWorkerMessage) => port2.postMessage(message);
  const close = () => {
    controller.abort();
    port1.close();
    port2.close();
  };
  return { session, controller, terminate, send, close };
};

it('cancels a pending download without waiting for load to return', async ({ onTestFinished }) => {
  const loading = Promise.withResolvers<void>();
  const { session, controller, terminate, close } = setup(() => {
    loading.resolve();
    return new Promise(() => {});
  });
  onTestFinished(close);
  const pending = session.start(controller.signal);
  await loading.promise;
  controller.abort();
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  expect(terminate).toHaveBeenCalledOnce();
});

it('releases the worker if model loading fails', async ({ onTestFinished }) => {
  const { session, controller, terminate, close } = setup(async () => {
    throw new Error('Model unavailable');
  });
  onTestFinished(close);
  await expect(session.start(controller.signal)).rejects.toThrow('Model unavailable');
  expect(terminate).toHaveBeenCalledOnce();
});

it('sends ordered commands with the original sample rates and routes worker events by type', async ({
  onTestFinished,
}) => {
  const addAudioChunk = vi.fn();
  const load = vi.fn(async () => {
    send({ workerMessage: true, type: 'loading', loaded: 1, total: 2 });
    return proxy({ addAudioChunk });
  });
  const { session: transcriber, controller, terminate, send, close } = setup(load);
  onTestFinished(close);
  const events: string[] = [];
  transcriber.emitter.on('*', type => events.push(type));
  const loading = vi.fn();
  const provisional = vi.fn();
  const received = Promise.withResolvers<void>();
  const segment = vi.fn(() => received.resolve());
  const onError = vi.fn();
  transcriber.emitter.on('loading', loading);
  transcriber.emitter.on('provisionalSegment', provisional);
  transcriber.emitter.on('segment', segment);
  transcriber.emitter.on('error', onError);
  const first = new Float32Array([0.25]);
  const second = new Float32Array([-0.5]);
  const started = await transcriber.start(controller.signal);
  expect(load).toHaveBeenCalledWith(4);
  expect(loading).toHaveBeenCalledWith({ loaded: 1, total: 2 });
  await started.addAudioChunk(first, 48_000);
  await started.addAudioChunk(second, 16_000);
  send({ workerMessage: true, type: 'provisionalSegment', text: 'Hi' });
  send({ workerMessage: true, type: 'error', error: new Error('Recognition failed') });
  send({ workerMessage: true, type: 'segment', text: 'Hi.', startMs: 500, endMs: 1250 });
  await received.promise;
  controller.abort();
  controller.abort();
  expect(events).toEqual(['loading', 'provisionalSegment', 'error', 'segment']);
  expect(addAudioChunk.mock.calls).toEqual([
    [first, 48_000],
    [second, 16_000],
  ]);
  expect(provisional).toHaveBeenCalledWith({ text: 'Hi' });
  expect(onError).toHaveBeenCalledWith({ error: new Error('Recognition failed') });
  expect(segment).toHaveBeenCalledWith({ text: 'Hi.', startMs: 500, endMs: 1250 });
  expect(terminate).toHaveBeenCalledOnce();
  expect(terminate).toHaveBeenCalledAfter(segment);
});
