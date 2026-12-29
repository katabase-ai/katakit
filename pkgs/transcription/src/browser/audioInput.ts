/** One capture's mono PCM. Each consumer gets an independent reader. */
export type AudioStream = {
  readonly sampleRate: number;
  getStream(): ReadableStream<Float32Array>;
  /** Latest root mean square amplitude, or zero before delivery. */
  getLevel(): number;
};

/** Capture lifecycle, independent of recognizer loading and transcription. */
export type AudioInputState =
  | {
      phase:
        | 'idle'
        | 'preparing'
        | 'ready'
        | 'starting'
        | 'running'
        | 'stopping'
        | 'ended'
        | 'disposed';
    }
  | { phase: 'error'; error: Error };

/** One restartable source. Its owner releases it independently of readers. */
export type AudioInput = {
  readonly state: AudioInputState;
  readonly current: AudioStream | undefined;
  /** Observe subsequent changes. The returned function removes just this listener. */
  subscribe(listener: (state: AudioInputState) => void): () => void;
  /** Begin permission and audio context setup in the user gesture, without delivering PCM. */
  prepare(): Promise<void>;
  /** Implicitly prepare if needed. Concurrent starts share a result; cancellation returns undefined. */
  start(): Promise<AudioStream | undefined>;
  /** Cancel pending setup or flush and close all readers. Await before restarting. */
  stop(): Promise<void>;
  /** Permanently close the input. */
  dispose(): Promise<void>;
};

type Capture<T extends AudioStream> = {
  prepare(): Promise<void>;
  start(): Promise<T>;
  stop(): Promise<void>;
};

/** Each attempt owns its own grant, even if permission settles after cancellation. */
export const createInput = <T extends AudioStream>(
  create: (end: (error?: Error) => void) => Capture<T>
) => {
  type Attempt = {
    capture?: Capture<T>;
    ready: PromiseWithResolvers<void>;
    started?: PromiseWithResolvers<T | undefined>;
  };
  let attempt: Attempt | undefined;
  let current: T | undefined;
  let closing: Promise<void> | undefined;
  let disposed = false;
  let state: AudioInputState = { phase: 'idle' };
  const listeners = new Set<(state: AudioInputState) => void>();
  const publish = (next: AudioInputState) => {
    state = next;
    for (const listener of listeners) {
      if (state !== next) break;
      try {
        listener(next);
      } catch (error) {
        // A view failure must not interrupt permission cleanup or strand other readers.
        if (typeof globalThis.reportError === 'function') globalThis.reportError(error);
        else console.error(error);
      }
    }
    if (next.phase === 'disposed') listeners.clear();
  };
  const failure = (error: unknown): AudioInputState => ({
    phase: 'error',
    error: error instanceof Error ? error : new Error(String(error)),
  });

  const close = (final: AudioInputState): Promise<void> => {
    const previous = attempt;
    attempt = undefined;
    current = undefined;
    if (!previous) {
      if (!closing && disposed && state.phase !== 'disposed') publish({ phase: 'disposed' });
      return closing ?? Promise.resolve();
    }
    const done = Promise.withResolvers<void>();
    const pending = closing;
    if (final.phase !== 'error') {
      previous.ready.resolve();
      previous.started?.resolve(undefined);
    }
    closing = done.promise;
    publish({ phase: 'stopping' });
    const release = async () => {
      try {
        if (pending) await pending;
        await previous.capture?.stop();
        done.resolve();
      } catch (error) {
        final = failure(error);
        done.reject(error);
      } finally {
        if (closing === done.promise) closing = undefined;
        if (final.phase === 'error') {
          previous.ready.reject(final.error);
          previous.started?.reject(final.error);
        }
        if (!attempt && !closing) publish(disposed ? { phase: 'disposed' } : final);
      }
    };
    void release();
    return done.promise;
  };

  const finish = async (request: Attempt, result: AudioInputState) => {
    if (attempt !== request) return;
    try {
      await close(result);
    } catch {
      // Autonomous termination reports cleanup failures through state.
    }
  };

  const begin = () => {
    if (attempt) return attempt;
    const request: Attempt = { ready: Promise.withResolvers<void>() };
    attempt = request;
    const prepare = async () => {
      try {
        if (closing) await closing;
        if (attempt !== request) return;
        request.capture = create(
          error => void finish(request, error ? failure(error) : { phase: 'ended' })
        );
        publish({ phase: 'preparing' });
        if (attempt !== request) return;
        await request.capture.prepare();
        if (attempt !== request) return;
        publish({ phase: 'ready' });
        request.ready.resolve();
      } catch (error) {
        await finish(request, failure(error));
      }
    };
    void prepare();
    return request;
  };

  const start = () => {
    if (disposed) return Promise.reject(new Error('Audio input disposed'));
    const request = begin();
    if (request.started) return request.started.promise;
    const started = Promise.withResolvers<T | undefined>();
    request.started = started;
    const run = async () => {
      try {
        await request.ready.promise;
        if (attempt !== request) return started.resolve(undefined);
        publish({ phase: 'starting' });
        if (attempt !== request) return;
        const stream = await request.capture!.start();
        if (attempt !== request) return;
        current = stream;
        publish({ phase: 'running' });
        started.resolve(stream);
      } catch (error) {
        await finish(request, failure(error));
        started.reject(error);
      }
    };
    void run();
    return started.promise;
  };
  return {
    get state() {
      return state;
    },
    get current() {
      return current;
    },
    get opening() {
      return !!attempt && !current;
    },
    subscribe(listener: (state: AudioInputState) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    prepare: () =>
      disposed ? Promise.reject(new Error('Audio input disposed')) : begin().ready.promise,
    start,
    stop: () => close({ phase: 'idle' }),
    dispose: () => {
      disposed = true;
      return close({ phase: 'disposed' });
    },
  };
};
