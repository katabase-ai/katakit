import { transfer, wrap } from 'comlink';
import mitt from 'mitt';
import type { PoseLandmarkerWorkerApi } from './poseLandmarker.worker';

type PoseLandmark = {
  x: number;
  y: number;
  z: number;
  visibility: number;
  presence?: number;
};

/** One result per processed frame. Both arrays are empty when no pose is detected. */
export type PoseLandmarkerEvents = {
  error: { error: Error };
  result: {
    timestampMs: number;
    /** 33 points per pose, with x and y normalized by frame width and height. */
    landmarks: PoseLandmark[][];
    /** The same points in meters relative to the midpoint of the hips. */
    worldLandmarks: PoseLandmark[][];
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
 * Track one person's body landmarks with MediaPipe Pose Landmarker Lite in a
 * dedicated worker. Each `addVideoFrame` takes ownership of the frame. Await
 * it before reading again and abort the session's signal to release the worker.
 */
export const poseLandmarker = () => ({
  key: 'mediapipe-pose-landmarker',
  create() {
    const emitter = mitt<PoseLandmarkerEvents>();

    const start = async (signal: AbortSignal) => {
      signal.throwIfAborted();
      const { default: PoseLandmarkerWorker } =
        await import('./poseLandmarker.worker?worker&inline');
      signal.throwIfAborted();

      const worker = new PoseLandmarkerWorker();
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
        const remote = wrap<PoseLandmarkerWorkerApi>(worker);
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
