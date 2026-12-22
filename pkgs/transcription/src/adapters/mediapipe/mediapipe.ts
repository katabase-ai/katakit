import { type Remote, transfer, wrap } from 'comlink';
import mitt from 'mitt';
import type { GenericErrorEvent } from '../adapter';
import type { MediaPipeWorkerApi } from './mediapipe.worker';

type Category = { categoryName: string; score: number };
type Landmark = { x: number; y: number; z: number };

/** One result per processed frame. Arrays share a hand index and are empty if no hand is visible. */
export type GestureRecognizerEvents = GenericErrorEvent & {
  result: {
    timestampMs: number;
    gestures: Category[][];
    handedness: Category[][];
    landmarks: Landmark[][];
    worldLandmarks: Landmark[][];
  };
};

/** One result per processed frame, with an empty `detections` array when no face is visible. */
export type FaceDetectorEvents = GenericErrorEvent & {
  result: {
    timestampMs: number;
    detections: {
      categories: Category[];
      /** Top-left corner and dimensions in pixels. */
      boundingBox?: { originX: number; originY: number; width: number; height: number };
      /** Eye, nose, mouth and ear positions normalized by frame width and height. */
      keypoints: { x: number; y: number }[];
    }[];
  };
};

// Terminating a worker leaves unanswered Comlink calls pending. Only listen for
// cancellation while the call is in flight, so finished frames can be released.
const waitForWorker = async <T>(call: Promise<T>, signal: AbortSignal) => {
  const cancelled = Promise.withResolvers<never>();
  const cancel = () => cancelled.reject(signal.reason);
  signal.addEventListener('abort', cancel);
  try {
    return await Promise.race([call, cancelled.promise]);
  } finally {
    signal.removeEventListener('abort', cancel);
  }
};

/**
 * Recognize static hand gestures in a dedicated MediaPipe worker.
 * Start the session with an AbortSignal and await each `addVideoFrame` before
 * reading the next frame. Submission transfers ownership of the frame.
 */
export const gestureRecognizer = () =>
  mediaPipeAdapter<GestureRecognizerEvents>('mediapipe-gesture-recognizer', worker =>
    worker.loadGestureRecognizer()
  );

/**
 * Detect faces at close range with MediaPipe BlazeFace in a dedicated worker.
 * Await each `addVideoFrame` before reading the next frame. The worker takes
 * ownership of each frame. Abort the session's signal to release the worker.
 */
export const faceDetector = () =>
  mediaPipeAdapter<FaceDetectorEvents>('mediapipe-face-detector', worker =>
    worker.loadFaceDetector()
  );

const mediaPipeAdapter = <Events extends GenericErrorEvent & { result: unknown }>(
  key: string,
  load: (
    worker: Remote<MediaPipeWorkerApi>
  ) => Promise<(frame: VideoFrame) => Promise<Events['result']>>
) => ({
  key,
  create() {
    const emitter = mitt<Events>();

    const start = async (signal: AbortSignal) => {
      signal.throwIfAborted();
      const { default: MediaPipeWorker } = await import('./mediapipe.worker?worker&inline');
      signal.throwIfAborted();

      const worker = new MediaPipeWorker();
      const failure = new AbortController();
      const lifetime = AbortSignal.any([signal, failure.signal]);
      lifetime.addEventListener(
        'abort',
        () => {
          worker.onerror = null;
          worker.terminate();
        },
        { once: true }
      );
      worker.onerror = event => {
        const error = event.error ?? new Error(event.message);
        failure.abort(error);
        emitter.emit('error', { error });
      };

      try {
        const remote = wrap<MediaPipeWorkerApi>(worker);
        const processFrame = await waitForWorker(load(remote), lifetime);
        lifetime.throwIfAborted();

        const addVideoFrame = async (frame: VideoFrame) => {
          try {
            lifetime.throwIfAborted();
            const result = await waitForWorker(processFrame(transfer(frame, [frame])), lifetime);
            lifetime.throwIfAborted();
            emitter.emit('result', result);
          } finally {
            // Also release the caller's frame if transfer failed or was cancelled.
            frame.close();
          }
        };

        return { addVideoFrame };
      } catch (error) {
        failure.abort(error);
        throw error;
      }
    };

    return { emitter, start };
  },
});
