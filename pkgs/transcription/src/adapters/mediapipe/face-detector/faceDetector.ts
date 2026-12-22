import { transfer, wrap } from 'comlink';
import mitt from 'mitt';
import type { FaceDetectorWorkerApi } from './faceDetector.worker';

/** One result per processed frame, with an empty `detections` array when no face is visible. */
export type FaceDetectorEvents = {
  error: { error: Error };
  result: {
    timestampMs: number;
    detections: {
      categories: { categoryName: string; score: number }[];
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
 * Detect faces at close range with MediaPipe BlazeFace in a dedicated worker.
 * Await each `addVideoFrame` before reading the next frame. The worker takes
 * ownership of each frame. Abort the session's signal to release the worker.
 */
export const faceDetector = () => ({
  key: 'mediapipe-face-detector',
  create() {
    const emitter = mitt<FaceDetectorEvents>();

    const start = async (signal: AbortSignal) => {
      signal.throwIfAborted();
      const { default: FaceDetectorWorker } = await import('./faceDetector.worker?worker&inline');
      signal.throwIfAborted();

      const worker = new FaceDetectorWorker();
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
        const remote = wrap<FaceDetectorWorkerApi>(worker);
        const detect = await waitForWorker(remote.load(), lifetime);
        lifetime.throwIfAborted();

        const addVideoFrame = async (frame: VideoFrame) => {
          try {
            lifetime.throwIfAborted();
            const result = await waitForWorker(detect(transfer(frame, [frame])), lifetime);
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
