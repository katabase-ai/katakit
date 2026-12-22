import { expect, it, vi } from 'vitest';
import type { FaceDetectorWorkerApi } from './faceDetector.worker';

const { forVisionTasks, createFaceDetector } = vi.hoisted(() => ({
  forVisionTasks: vi.fn(),
  createFaceDetector: vi.fn(),
}));
vi.mock('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs', () => ({
  FilesetResolver: { forVisionTasks },
  FaceDetector: { createFromOptions: createFaceDetector },
}));

let api: FaceDetectorWorkerApi;
vi.mock('comlink', async original => ({
  ...(await original<typeof import('comlink')>()),
  expose(worker: FaceDetectorWorkerApi) {
    api = worker;
  },
}));

it('runs short-range BlazeFace in milliseconds and closes every received frame', async () => {
  await import('./faceDetector.worker');
  const fileset = {};
  forVisionTasks.mockResolvedValue(fileset);
  const detections = [{ categories: [{ score: 0.9 }], keypoints: [{ x: 0.4, y: 0.6 }] }];
  const detectForVideo = vi.fn(() => ({ detections }));
  createFaceDetector.mockResolvedValue({ detectForVideo });
  const detect = await api.load();
  expect(forVisionTasks).toHaveBeenCalledWith(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm',
    true
  );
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

  const next = { timestamp: 120_000, close: vi.fn() };
  detectForVideo.mockImplementation(() => {
    throw new Error('Detection failed');
  });
  expect(() => detect(next as unknown as VideoFrame)).toThrow('Detection failed');
  expect(next.close).toHaveBeenCalledOnce();
});
