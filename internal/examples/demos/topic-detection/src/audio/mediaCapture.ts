import { createFileAudioInput, createTabAudioInput } from '@katakit/transcription/browser';

/** Cancel the wait for an operation owned by the host. */
export const abortable = <T>(promise: Promise<T>, signal: AbortSignal): Promise<T> =>
  new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener('abort', abort, { once: true });
    void (async () => {
      try {
        resolve(await promise);
      } catch (error) {
        reject(error);
      } finally {
        signal.removeEventListener('abort', abort);
      }
    })();
  });

/** Observe a pending browser operation immediately; its owner still awaits the original promise. */
export const observe = async (promise: Promise<unknown>, onError?: (error: unknown) => void) => {
  try {
    await promise;
  } catch (error) {
    onError?.(error);
  }
};

export type MediaCapture = {
  ready?: Promise<unknown>;
  start: (write: (samples: Float32Array, rate: number) => void) => Promise<void>;
  stop: () => Promise<void>;
};

/** Start the chooser in the click. Attach the reader only once recognition is ready. */
export const prepareMediaCapture = ({
  file,
  position,
  signal,
  onEnded,
  onProgress,
  onError,
}: {
  file?: File;
  position: number;
  signal: AbortSignal;
  onEnded: () => void;
  onProgress: (position: number, duration: number) => void;
  onError: (error: Error) => void;
}): MediaCapture => {
  const clip = file && createFileAudioInput(file);
  clip?.seek(position);
  const input = clip ?? createTabAudioInput();
  const ready = abortable(input.prepare(), signal);
  void observe(ready);
  let reading: Promise<void> | undefined;
  const progress = () => {
    if (clip) onProgress(clip.position, clip.duration ?? 0);
  };
  const unsubscribe = input.subscribe(state => {
    if (signal.aborted) return;
    if (state.phase === 'ended') onEnded();
    if (state.phase === 'error' && (reading || clip)) onError(state.error);
  });
  const fail = (error: unknown) =>
    onError(error instanceof Error ? error : new Error(String(error)));
  const cancel = () => void observe(input.dispose(), fail);
  signal.addEventListener('abort', cancel, { once: true });
  return {
    ready,
    async start(write) {
      await ready;
      signal.throwIfAborted();
      if (input.state.phase === 'error') throw input.state.error;
      if (input.state.phase !== 'ready') throw new DOMException('Capture stopped', 'AbortError');
      const stream = await input.start();
      signal.throwIfAborted();
      if (!stream) throw new DOMException('Capture stopped', 'AbortError');
      const reader = stream.getStream().getReader();
      reading = (async () => {
        let samples = 0;
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            write(value, stream.sampleRate);
            samples += value.length;
            if (samples >= stream.sampleRate / 4) {
              progress();
              samples = 0;
            }
          }
        } finally {
          reader.releaseLock();
        }
      })();
      void observe(reading, fail);
    },
    async stop() {
      unsubscribe();
      signal.removeEventListener('abort', cancel);
      try {
        await input.dispose();
      } finally {
        await reading;
        progress();
      }
    },
  };
};
