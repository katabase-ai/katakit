import { expose } from 'comlink';
import { afterEach, expect, it, vi } from 'vitest';
import { moonshine, type MoonshineWorkerMessage } from './moonshine';
import type { MoonshineWorkerApi } from './moonshine.worker';

afterEach(() => {
  vi.useRealTimers();
  vi.doUnmock('./moonshine.worker?worker&inline');
});

it('does not construct a worker when cancelled during import', async () => {
  const constructed = vi.fn();
  vi.doMock('./moonshine.worker?worker&inline', () => ({ default: constructed }));
  const controller = new AbortController();
  const pending = moonshine({ arch: 'tiny' }).create().start(controller.signal);
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  expect(constructed).not.toHaveBeenCalled();
});

const setup = (
  load: MoonshineWorkerApi['load'],
  turnSilenceMs?: number,
  addAudioChunk = vi.fn(),
  finish = vi.fn()
) => {
  const { port1, port2 } = new MessageChannel();
  const terminate = vi.fn(() => port1.close());
  vi.doMock('./moonshine.worker?worker&inline', () => ({
    default: class {
      constructor() {
        return Object.assign(port1, { terminate });
      }
    },
  }));
  expose({ load, addAudioChunk, finish }, port2);
  const controller = new AbortController();
  const session = moonshine({ arch: 'small', turnSilenceMs }).create();
  const send = (message: MoonshineWorkerMessage) => port2.postMessage(message);
  const close = () => {
    controller.abort();
    port1.close();
    port2.close();
  };
  return { session, controller, terminate, send, close };
};

it('ends a turn once after the last final line, ignoring drafts and audio gaps', async ({
  onTestFinished,
}) => {
  const load = async () => {};
  const { session, controller, send, close } = setup(load, 500);
  onTestFinished(close);
  await session.start(controller.signal);
  vi.useFakeTimers();
  const end = vi.fn();
  session.emitter.on('turnEnd', end);
  const deliver = async (type: 'segment' | 'provisionalSegment', startMs: number) => {
    const received = Promise.withResolvers<void>();
    const onMessage = () => received.resolve();
    session.emitter.on(type, onMessage);
    if (type === 'segment') {
      send({ workerMessage: true, type, text: 'Hi', startMs, endMs: startMs + 100 });
    } else {
      send({ workerMessage: true, type, text: 'Hi' });
    }
    await received.promise;
    session.emitter.off(type, onMessage);
  };
  await deliver('segment', 0);
  vi.advanceTimersByTime(450);
  await deliver('segment', 30_000);
  vi.advanceTimersByTime(499);
  await deliver('provisionalSegment', 30_100);
  expect(end).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(end).toHaveBeenCalledOnce();
  await deliver('segment', 31_000);
  controller.abort();
  vi.advanceTimersByTime(1000);
  expect(end).toHaveBeenCalledOnce();
});

it('rejects outstanding audio submissions when abort terminates the worker', async ({
  onTestFinished,
}) => {
  const write = vi.fn(() => new Promise(() => {}));
  const { session, controller, close } = setup(async () => {}, undefined, write);
  onTestFinished(close);
  const input = await session.start(controller.signal);
  const pending = input.addAudioChunk(new Float32Array(1), 16000);
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
});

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
  });
  const {
    session: transcriber,
    controller,
    terminate,
    send,
    close,
  } = setup(load, undefined, addAudioChunk);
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

it('delivers the last line and one boundary before finish resolves, without terminating', async ({
  onTestFinished,
}) => {
  const flush = vi.fn(() =>
    send({ workerMessage: true, type: 'segment', text: 'tail', startMs: 0, endMs: 100 })
  );
  const { session, controller, terminate, send, close } = setup(
    async () => {},
    undefined,
    vi.fn(),
    flush
  );
  onTestFinished(close);
  const events: string[] = [];
  session.emitter.on('*', type => events.push(type));
  const input = await session.start(controller.signal);
  await Promise.all([input.finish!(), input.finish!()]);
  expect(flush).toHaveBeenCalledOnce();
  expect(events).toEqual(['segment', 'turnEnd']);
  expect(terminate).not.toHaveBeenCalled();
  await input.addAudioChunk(new Float32Array(1), 16000);
});

it('aborts a pending finish without waiting for a worker acknowledgement', async ({
  onTestFinished,
}) => {
  const { session, controller, close } = setup(
    async () => {},
    undefined,
    vi.fn(),
    vi.fn(() => new Promise(() => {}))
  );
  onTestFinished(close);
  const input = await session.start(controller.signal);
  const pending = input.finish!();
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
});
