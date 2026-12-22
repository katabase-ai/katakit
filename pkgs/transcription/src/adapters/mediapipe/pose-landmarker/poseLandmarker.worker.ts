import { expose, proxy } from 'comlink';

type Vision = typeof import('@mediapipe/tasks-vision');

const sdk = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const modelAssetPath =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const load = async () => {
  const sdkUrl = `${sdk}/vision_bundle.mjs`;
  const { FilesetResolver, PoseLandmarker } = (await import(sdkUrl)) as Vision;
  const fileset = await FilesetResolver.forVisionTasks(`${sdk}/wasm`, true);
  const landmarker = await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
    outputSegmentationMasks: false,
  });

  return proxy((frame: VideoFrame) => {
    try {
      const timestampMs = frame.timestamp / 1000;
      const { landmarks, worldLandmarks } = landmarker.detectForVideo(frame, timestampMs);
      return { timestampMs, landmarks, worldLandmarks };
    } finally {
      frame.close();
    }
  });
};

const api = { load };
export type PoseLandmarkerWorkerApi = typeof api;
expose(api);
