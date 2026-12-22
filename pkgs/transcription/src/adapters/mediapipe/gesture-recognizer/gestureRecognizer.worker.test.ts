import { expect, it, vi } from 'vitest';
import type { GestureRecognizerWorkerApi } from './gestureRecognizer.worker';

const { forVisionTasks, createGestureRecognizer } = vi.hoisted(() => ({
  forVisionTasks: vi.fn(),
  createGestureRecognizer: vi.fn(),
}));
vi.mock('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs', () => ({
  FilesetResolver: { forVisionTasks },
  GestureRecognizer: { createFromOptions: createGestureRecognizer },
}));

let api: GestureRecognizerWorkerApi;
vi.mock('comlink', async original => ({
  ...(await original<typeof import('comlink')>()),
  expose(worker: GestureRecognizerWorkerApi) {
    api = worker;
  },
}));

it('runs gesture recognition in milliseconds and closes every received frame', async () => {
  await import('./gestureRecognizer.worker');
  const fileset = {};
  forVisionTasks.mockResolvedValue(fileset);
  const recognizeForVideo = vi.fn();
  createGestureRecognizer.mockResolvedValue({ recognizeForVideo });
  const recognize = await api.load();
  expect(forVisionTasks).toHaveBeenCalledWith(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm',
    true
  );
  expect(createGestureRecognizer).toHaveBeenCalledWith(fileset, {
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
