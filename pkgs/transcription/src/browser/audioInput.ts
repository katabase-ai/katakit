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
  create: (end: (error?: Error) => void, signal: AbortSignal) => Capture<T>
) => {
  type Attempt = {
    controller: AbortController;
    capture?: Capture<T>;
    stream?: T;
    ready: PromiseWithResolvers<void>;
    started?: PromiseWithResolvers<T | undefined>;
  };
  let attempt: Attempt | undefined;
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

  const release = async (
    previous: Attempt,
    final: AudioInputState,
    done: PromiseWithResolvers<void>
  ) => {
    try {
      await previous.capture?.stop();
      done.resolve();
    } catch (error) {
      final = failure(error);
      done.reject(error);
    } finally {
      closing = undefined;
      if (final.phase === 'error') {
        previous.ready.reject(final.error);
        previous.started?.reject(final.error);
      }
      if (!attempt) publish(disposed ? { phase: 'disposed' } : final);
    }
  };

  const close = (final: AudioInputState): Promise<void> => {
    const previous = attempt;
    if (!previous) {
      if (!closing && disposed && state.phase !== 'disposed') publish({ phase: 'disposed' });
      return closing ?? Promise.resolve();
    }
    attempt = undefined;
    if (final.phase !== 'error') {
      previous.ready.resolve();
      previous.started?.resolve(undefined);
    }
    // A restart queued behind cleanup has acquired nothing. Cancelling it
    // shares the original release instead of starting another shutdown.
    if (closing) {
      previous.controller.abort();
      return closing;
    }
    const done = Promise.withResolvers<void>();
    closing = done.promise;
    publish({ phase: 'stopping' });
    previous.controller.abort();
    void release(previous, final, done);
    return done.promise;
  };

  const finish = async (request: Attempt, result: AudioInputState) => {
    if (request.controller.signal.aborted) return;
    try {
      await close(result);
    } catch {
      // Autonomous termination reports cleanup failures through state.
    }
  };

  // Preparation must enter the browser synchronously in the user gesture.
  // Only a restart can have a preceding release to wait for.
  const prepare = async (request: Attempt) => {
    const { signal } = request.controller;
    try {
      if (closing) await closing;
      if (signal.aborted) return;
      request.capture = create(
        error => void finish(request, error ? failure(error) : { phase: 'ended' }),
        signal
      );
      publish({ phase: 'preparing' });
      if (signal.aborted) return;
      await request.capture.prepare();
      if (signal.aborted) return;
      publish({ phase: 'ready' });
      request.ready.resolve();
    } catch (error) {
      await finish(request, failure(error));
    }
  };

  const begin = () => {
    if (attempt) return attempt;
    const request: Attempt = {
      controller: new AbortController(),
      ready: Promise.withResolvers<void>(),
    };
    attempt = request;
    void prepare(request);
    return request;
  };

  const deliver = async (request: Attempt, started: PromiseWithResolvers<T | undefined>) => {
    const { signal } = request.controller;
    try {
      await request.ready.promise;
      if (!request.capture || signal.aborted) return started.resolve(undefined);
      publish({ phase: 'starting' });
      if (signal.aborted) return;
      const stream = await request.capture.start();
      if (signal.aborted) return;
      request.stream = stream;
      publish({ phase: 'running' });
      started.resolve(stream);
    } catch (error) {
      await finish(request, failure(error));
      started.reject(error);
    }
  };
  const start = () => {
    if (disposed) return Promise.reject(new Error('Audio input disposed'));
    const request = begin();
    if (!request.started) {
      request.started = Promise.withResolvers<T | undefined>();
      void deliver(request, request.started);
    }
    return request.started.promise;
  };
  return {
    get state() {
      return state;
    },
    get current() {
      return attempt?.stream;
    },
    get opening() {
      return !!attempt && !attempt.stream;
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
