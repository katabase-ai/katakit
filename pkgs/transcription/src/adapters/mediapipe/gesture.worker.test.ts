import { expect, it, vi } from 'vitest';
import type { GestureWorkerApi } from './gesture.worker';

const { forVisionTasks, createFromOptions } = vi.hoisted(() => ({
  forVisionTasks: vi.fn(),
  createFromOptions: vi.fn(),
}));
vi.mock('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs', () => ({
  FilesetResolver: { forVisionTasks },
  GestureRecognizer: { createFromOptions },
}));

let api: GestureWorkerApi;
vi.mock('comlink', async original => ({
  ...(await original<typeof import('comlink')>()),
  expose(worker: GestureWorkerApi) {
    api = worker;
  },
}));

it('runs video inference in milliseconds and closes every received frame', async () => {
  await import('./gesture.worker');
  const fileset = {};
  forVisionTasks.mockResolvedValue(fileset);
  const recognizeForVideo = vi.fn();
  createFromOptions.mockResolvedValue({ recognizeForVideo });
  const recognize = await api.load();
  expect(forVisionTasks).toHaveBeenCalledWith(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm',
    true
  );
  expect(createFromOptions).toHaveBeenCalledWith(fileset, {
    baseOptions: {
      modelAssetPath:
        'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
      delegate: 'CPU',
    },
    runningMode: 'VIDEO',
  });

  const frame = { timestamp: 123_456, close: vi.fn() };
  const result = { gestures: [], landmarks: [], handedness: [], worldLandmarks: [] };
  recognizeForVideo.mockReturnValue(result);
  expect(recognize(frame as unknown as VideoFrame)).toEqual({ timestampMs: 123.456, ...result });
  expect(recognizeForVideo).toHaveBeenCalledWith(frame, 123.456);
  expect(frame.close).toHaveBeenCalledOnce();

  const next = { timestamp: 200_000, close: vi.fn() };
  recognizeForVideo.mockImplementation(() => {
    throw new Error('Recognition failed');
  });
  expect(() => recognize(next as unknown as VideoFrame)).toThrow('Recognition failed');
  expect(next.close).toHaveBeenCalledOnce();
});
