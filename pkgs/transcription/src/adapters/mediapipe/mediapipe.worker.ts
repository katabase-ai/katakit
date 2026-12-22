import { expose, proxy } from 'comlink';

type Vision = typeof import('@mediapipe/tasks-vision');

const sdk = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const gestureModel =
  'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
const faceModel =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

const loadVision = async () => {
  const sdkUrl = `${sdk}/vision_bundle.mjs`;
  const vision = (await import(sdkUrl)) as Vision;
  const fileset = await vision.FilesetResolver.forVisionTasks(`${sdk}/wasm`, true);
  return { vision, fileset };
};

const processFrames = <Result>(infer: (frame: VideoFrame, timestampMs: number) => Result) =>
  proxy((frame: VideoFrame) => {
    try {
      const timestampMs = frame.timestamp / 1000;
      return { timestampMs, ...infer(frame, timestampMs) };
    } finally {
      frame.close();
    }
  });

const api = {
  async loadGestureRecognizer() {
    const { vision, fileset } = await loadVision();
    const recognizer = await vision.GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: gestureModel, delegate: 'CPU' },
      runningMode: 'VIDEO',
    });
    return processFrames((frame, timestampMs) => recognizer.recognizeForVideo(frame, timestampMs));
  },

  async loadFaceDetector() {
    const { vision, fileset } = await loadVision();
    const detector = await vision.FaceDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: faceModel, delegate: 'CPU' },
      runningMode: 'VIDEO',
    });
    return processFrames((frame, timestampMs) => detector.detectForVideo(frame, timestampMs));
  },
};

export type MediaPipeWorkerApi = typeof api;
expose(api);
