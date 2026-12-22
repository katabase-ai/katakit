import { expose, proxy } from 'comlink';
import { afterEach, expect, it, vi } from 'vitest';
import { poseLandmarker } from './poseLandmarker';

afterEach(() => vi.doUnmock('./poseLandmarker.worker?worker&inline'));

const setup = () => {
  const { port1, port2 } = new MessageChannel();
  const terminate = vi.fn(() => {
    port1.close();
    port2.close();
  });
  const worker = Object.assign(port1, { terminate, onerror: null as Worker['onerror'] });
  vi.doMock('./poseLandmarker.worker?worker&inline', () => ({
    default: class {
      constructor() {
        return worker;
      }
    },
  }));
  const load = vi.fn();
  expose({ load }, port2);
  const controller = new AbortController();
  const session = poseLandmarker().create();
  return { load, session, controller, worker };
};

// Node has no VideoFrame. An ArrayBuffer exercises the same transferable path.
const makeFrame = () => Object.assign(new ArrayBuffer(8), { close: vi.fn() });

it('transfers frames and clears both sets of landmarks when the person leaves view', async () => {
  const pose = {
    timestampMs: 50,
    landmarks: [[{ x: 0.4, y: 0.2, z: -0.1, visibility: 0.98, presence: 0.99 }]],
    worldLandmarks: [[{ x: -0.1, y: -0.6, z: -0.2, visibility: 0.98 }]],
  };
  const empty = { timestampMs: 80, landmarks: [], worldLandmarks: [] };
  const { load, session, controller, worker } = setup();
  const detect = vi.fn().mockReturnValueOnce(pose).mockReturnValueOnce(empty);
  load.mockResolvedValue(proxy(detect));
  const result = vi.fn();
  session.emitter.on('result', result);
  const started = await session.start(controller.signal);

  for (const expected of [pose, empty]) {
    const frame = makeFrame();
    await started.addVideoFrame(frame as unknown as VideoFrame);
    expect(frame.byteLength).toBe(0);
    expect(result).toHaveBeenLastCalledWith(expected);
  }
  controller.abort();
  expect(result).toHaveBeenCalledTimes(2);
  expect(worker.terminate).toHaveBeenCalledOnce();
});

it('cancels a pending download and releases the worker', async () => {
  const loading = Promise.withResolvers<void>();
  const { load, session, controller, worker } = setup();
  load.mockImplementation(() => {
    loading.resolve();
    return new Promise(() => {});
  });
  const pending = session.start(controller.signal);
  await loading.promise;
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  expect(worker.terminate).toHaveBeenCalledOnce();
});

it('rejects startup and releases the worker when the model fails to load', async () => {
  const { load, session, controller, worker } = setup();
  load.mockRejectedValue(new Error('Model unavailable'));
  await expect(session.start(controller.signal)).rejects.toThrow('Model unavailable');
  controller.abort();
  expect(worker.terminate).toHaveBeenCalledOnce();
});

it('aborts in-flight detection and closes a frame submitted after cancellation', async () => {
  const processing = Promise.withResolvers<void>();
  const { load, session, controller, worker } = setup();
  load.mockResolvedValue(
    proxy(() => {
      processing.resolve();
      return new Promise(() => {});
    })
  );
  const result = vi.fn();
  session.emitter.on('result', result);
  const started = await session.start(controller.signal);
  const pending = started.addVideoFrame(makeFrame() as unknown as VideoFrame);
  await processing.promise;
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  const late = makeFrame();
  await expect(started.addVideoFrame(late as unknown as VideoFrame)).rejects.toBe(
    controller.signal.reason
  );
  expect(late.close).toHaveBeenCalledOnce();
  expect(result).not.toHaveBeenCalled();
  expect(worker.terminate).toHaveBeenCalledOnce();
});

it('reports a worker crash and rejects further frames with the same error', async () => {
  const { load, session, controller, worker } = setup();
  load.mockResolvedValue(proxy(vi.fn()));
  const onError = vi.fn();
  session.emitter.on('error', onError);
  const started = await session.start(controller.signal);
  const error = new Error('Worker crashed');
  worker.onerror?.({ error } as ErrorEvent);
  expect(onError).toHaveBeenCalledWith({ error });
  await expect(started.addVideoFrame(makeFrame() as unknown as VideoFrame)).rejects.toBe(error);
  controller.abort();
  expect(worker.terminate).toHaveBeenCalledOnce();
});
