import { transfer, wrap } from 'comlink';
import mitt from 'mitt';
import type { GestureRecognizerWorkerApi } from './gestureRecognizer.worker';

type Category = { categoryName: string; score: number };
type Landmark = { x: number; y: number; z: number };

/** One result per processed frame. Arrays share a hand index and are empty if no hand is visible. */
export type GestureRecognizerEvents = {
  error: { error: Error };
  result: {
    timestampMs: number;
    gestures: Category[][];
    handedness: Category[][];
    landmarks: Landmark[][];
    worldLandmarks: Landmark[][];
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
export const gestureRecognizer = () => ({
  key: 'mediapipe-gesture-recognizer',
  create() {
    const emitter = mitt<GestureRecognizerEvents>();

    const start = async (signal: AbortSignal) => {
      signal.throwIfAborted();
      const { default: GestureRecognizerWorker } =
        await import('./gestureRecognizer.worker?worker&inline');
      signal.throwIfAborted();

      const worker = new GestureRecognizerWorker();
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
        const remote = wrap<GestureRecognizerWorkerApi>(worker);
        const recognize = await waitForWorker(remote.load(), lifetime);
        lifetime.throwIfAborted();

        const addVideoFrame = async (frame: VideoFrame) => {
          try {
            lifetime.throwIfAborted();
            const result = await waitForWorker(recognize(transfer(frame, [frame])), lifetime);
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
