import { expose, proxy } from 'comlink';

type Vision = typeof import('@mediapipe/tasks-vision');

const sdk = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const modelAssetPath =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

const load = async () => {
  const sdkUrl = `${sdk}/vision_bundle.mjs`;
  const { FilesetResolver, FaceDetector } = (await import(sdkUrl)) as Vision;
  const fileset = await FilesetResolver.forVisionTasks(`${sdk}/wasm`, true);
  const detector = await FaceDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath, delegate: 'CPU' },
    runningMode: 'VIDEO',
  });

  return proxy((frame: VideoFrame) => {
    try {
      const timestampMs = frame.timestamp / 1000;
      return { timestampMs, ...detector.detectForVideo(frame, timestampMs) };
    } finally {
      frame.close();
    }
  });
};

const api = { load };
export type FaceDetectorWorkerApi = typeof api;
expose(api);
