import { expose, proxy } from 'comlink';

type Vision = typeof import('@mediapipe/tasks-vision');

const sdk = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const modelAssetPath =
  'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';

const load = async () => {
  const sdkUrl = `${sdk}/vision_bundle.mjs`;
  const { FilesetResolver, GestureRecognizer } = (await import(sdkUrl)) as Vision;
  const fileset = await FilesetResolver.forVisionTasks(`${sdk}/wasm`, true);
  const recognizer = await GestureRecognizer.createFromOptions(fileset, {
    baseOptions: { modelAssetPath, delegate: 'CPU' },
    runningMode: 'VIDEO',
  });

  return proxy((frame: VideoFrame) => {
    try {
      const timestampMs = frame.timestamp / 1000;
      return { timestampMs, ...recognizer.recognizeForVideo(frame, timestampMs) };
    } finally {
      frame.close();
    }
  });
};

const api = { load };
export type GestureRecognizerWorkerApi = typeof api;
expose(api);
