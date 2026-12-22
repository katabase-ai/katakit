import { beforeAll, expect, it, vi } from 'vitest';
import type { MediaPipeWorkerApi } from './mediapipe.worker';

const { forVisionTasks, createGestureRecognizer, createFaceDetector } = vi.hoisted(() => ({
  forVisionTasks: vi.fn(),
  createGestureRecognizer: vi.fn(),
  createFaceDetector: vi.fn(),
}));
vi.mock('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs', () => ({
  FilesetResolver: { forVisionTasks },
  GestureRecognizer: { createFromOptions: createGestureRecognizer },
  FaceDetector: { createFromOptions: createFaceDetector },
}));

let api: MediaPipeWorkerApi;
vi.mock('comlink', async original => ({
  ...(await original<typeof import('comlink')>()),
  expose(worker: MediaPipeWorkerApi) {
    api = worker;
  },
}));

const fileset = {};
beforeAll(async () => {
  await import('./mediapipe.worker');
  forVisionTasks.mockResolvedValue(fileset);
});

it('runs gesture recognition in milliseconds and closes every received frame', async () => {
  const recognizeForVideo = vi.fn();
  createGestureRecognizer.mockResolvedValue({ recognizeForVideo });
  const recognize = await api.loadGestureRecognizer();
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

it('loads only short-range BlazeFace and forwards detections with the frame timestamp', async () => {
  createGestureRecognizer.mockClear();
  const detections = [{ categories: [{ score: 0.9 }], keypoints: [{ x: 0.4, y: 0.6 }] }];
  const detectForVideo = vi.fn(() => ({ detections }));
  createFaceDetector.mockResolvedValue({ detectForVideo });
  const detect = await api.loadFaceDetector();
  expect(createGestureRecognizer).not.toHaveBeenCalled();
  expect(createFaceDetector).toHaveBeenCalledWith(fileset, {
    baseOptions: {
      modelAssetPath:
        'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
      delegate: 'CPU',
    },
    runningMode: 'VIDEO',
  });
  const frame = { timestamp: 78_125, close: vi.fn() };
  expect(detect(frame as unknown as VideoFrame)).toEqual({ timestampMs: 78.125, detections });
  expect(detectForVideo).toHaveBeenCalledWith(frame, 78.125);
  expect(frame.close).toHaveBeenCalledOnce();
});
