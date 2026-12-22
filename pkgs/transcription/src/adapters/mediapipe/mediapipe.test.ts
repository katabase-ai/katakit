import { expose, proxy } from 'comlink';
import { afterEach, expect, it, vi } from 'vitest';
import { faceDetector, gestureRecognizer } from './mediapipe';

afterEach(() => vi.doUnmock('./mediapipe.worker?worker&inline'));

const setup = () => {
  const { port1, port2 } = new MessageChannel();
  const terminate = vi.fn(() => {
    port1.close();
    port2.close();
  });
  vi.doMock('./mediapipe.worker?worker&inline', () => ({
    default: class {
      constructor() {
        return Object.assign(port1, { terminate });
      }
    },
  }));
  const api = { loadGestureRecognizer: vi.fn(), loadFaceDetector: vi.fn() };
  expose(api, port2);
  const controller = new AbortController();
  return { api, controller, terminate };
};

// Node has no VideoFrame. An ArrayBuffer exercises the same transferable path.
const submitFrame = async (started: { addVideoFrame(frame: VideoFrame): Promise<void> }) => {
  const frame = Object.assign(new ArrayBuffer(8), { close: vi.fn() });
  await started.addVideoFrame(frame as unknown as VideoFrame);
  expect(frame.byteLength).toBe(0);
};

it('transfers frames and emits each gesture result before submission completes', async () => {
  const hand = { timestampMs: 42, gestures: [[{ categoryName: 'Victory', score: 0.9 }]] };
  const empty = { timestampMs: 64, gestures: [] };
  const { api, controller, terminate } = setup();
  const recognize = vi.fn().mockReturnValueOnce(hand).mockReturnValueOnce(empty);
  api.loadGestureRecognizer.mockResolvedValue(proxy(recognize));
  const session = gestureRecognizer().create();
  const result = vi.fn();
  session.emitter.on('result', result);
  const started = await session.start(controller.signal);

  for (const expected of [hand, empty]) {
    await submitFrame(started);
    expect(result).toHaveBeenLastCalledWith(expected);
  }
  controller.abort();
  expect(api.loadFaceDetector).not.toHaveBeenCalled();
  expect(result).toHaveBeenCalledTimes(2);
  expect(terminate).toHaveBeenCalledOnce();
});

it('emits detections and clears them when the face leaves view', async () => {
  const face = {
    categories: [{ categoryName: '', score: 0.94 }],
    boundingBox: { originX: 30, originY: 40, width: 120, height: 120 },
    keypoints: [{ x: 0.25, y: 0.4 }],
  };
  const first = { timestampMs: 50, detections: [face] };
  const empty = { timestampMs: 80, detections: [] };
  const { api, controller, terminate } = setup();
  const detect = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(empty);
  api.loadFaceDetector.mockResolvedValue(proxy(detect));
  const session = faceDetector().create();
  const result = vi.fn();
  session.emitter.on('result', result);
  const started = await session.start(controller.signal);

  await submitFrame(started);
  expect(result).toHaveBeenCalledWith(first);
  await submitFrame(started);
  expect(result).toHaveBeenLastCalledWith(empty);
  controller.abort();
  expect(api.loadGestureRecognizer).not.toHaveBeenCalled();
  expect(terminate).toHaveBeenCalledOnce();
});

it('cancels a pending download and releases the worker', async () => {
  const loading = Promise.withResolvers<void>();
  const { api, controller, terminate } = setup();
  api.loadFaceDetector.mockImplementation(() => {
    loading.resolve();
    return new Promise(() => {});
  });
  const pending = faceDetector().create().start(controller.signal);
  await loading.promise;
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  expect(terminate).toHaveBeenCalledOnce();
});

it('rejects startup and releases the worker when the model fails to load', async () => {
  const { api, controller, terminate } = setup();
  api.loadGestureRecognizer.mockRejectedValue(new Error('Model unavailable'));
  await expect(gestureRecognizer().create().start(controller.signal)).rejects.toThrow(
    'Model unavailable'
  );
  controller.abort();
  expect(terminate).toHaveBeenCalledOnce();
});

it('aborts in-flight recognition and releases a frame submitted after cancellation', async () => {
  const processing = Promise.withResolvers<void>();
  const { api, controller, terminate } = setup();
  api.loadGestureRecognizer.mockResolvedValue(
    proxy(() => {
      processing.resolve();
      return new Promise(() => {});
    })
  );
  const session = gestureRecognizer().create();
  const result = vi.fn();
  session.emitter.on('result', result);
  const started = await session.start(controller.signal);
  const frame = Object.assign(new ArrayBuffer(8), { close: vi.fn() });
  const pending = started.addVideoFrame(frame as unknown as VideoFrame);
  await processing.promise;
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  const late = { close: vi.fn() };
  await expect(started.addVideoFrame(late as unknown as VideoFrame)).rejects.toBe(
    controller.signal.reason
  );
  expect(late.close).toHaveBeenCalledOnce();
  expect(result).not.toHaveBeenCalled();
  expect(terminate).toHaveBeenCalledOnce();
});
