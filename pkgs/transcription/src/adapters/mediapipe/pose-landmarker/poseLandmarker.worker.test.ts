import { expect, it, vi } from 'vitest';
import type { PoseLandmarkerWorkerApi } from './poseLandmarker.worker';

const { forVisionTasks, createPoseLandmarker } = vi.hoisted(() => ({
  forVisionTasks: vi.fn(),
  createPoseLandmarker: vi.fn(),
}));
vi.mock('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs', () => ({
  FilesetResolver: { forVisionTasks },
  PoseLandmarker: { createFromOptions: createPoseLandmarker },
}));

let api: PoseLandmarkerWorkerApi;
vi.mock('comlink', async original => ({
  ...(await original<typeof import('comlink')>()),
  expose(worker: PoseLandmarkerWorkerApi) {
    api = worker;
  },
}));

it('runs Pose Landmarker Lite in milliseconds and closes every received frame', async () => {
  await import('./poseLandmarker.worker');
  const fileset = {};
  forVisionTasks.mockResolvedValue(fileset);
  const landmarks = [[{ x: 0.45, y: 0.2, z: -0.1, visibility: 0.92 }]];
  const worldLandmarks = [[{ x: -0.05, y: -0.5, z: -0.2, visibility: 0.92 }]];
  const detectForVideo = vi.fn(() => ({ landmarks, worldLandmarks }));
  createPoseLandmarker.mockResolvedValue({ detectForVideo });
  const detect = await api.load();
  expect(forVisionTasks).toHaveBeenCalledWith(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm',
    true
  );
  expect(createPoseLandmarker).toHaveBeenCalledWith(fileset, {
    baseOptions: {
      modelAssetPath:
        'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
      delegate: 'CPU',
    },
    runningMode: 'VIDEO',
    numPoses: 1,
    outputSegmentationMasks: false,
  });

  const frame = { timestamp: 78_125, close: vi.fn() };
  expect(detect(frame as unknown as VideoFrame)).toEqual({
    timestampMs: 78.125,
    landmarks,
    worldLandmarks,
  });
  expect(detectForVideo).toHaveBeenCalledWith(frame, 78.125);
  expect(frame.close).toHaveBeenCalledOnce();

  const next = { timestamp: 120_000, close: vi.fn() };
  detectForVideo.mockImplementation(() => {
    throw new Error('Detection failed');
  });
  expect(() => detect(next as unknown as VideoFrame)).toThrow('Detection failed');
  expect(next.close).toHaveBeenCalledOnce();
});
