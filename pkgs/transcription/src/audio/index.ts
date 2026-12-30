import { broadcast } from '../misc/multicast';

export { rnnoise } from './rnnoise';

/** Mono PCM at a fixed rate. Each subscription receives its own stream of read-only buffers. */
export type AudioSource = {
  readonly sampleRate: number;
  /** Push sources should fail a lagging subscription when it reaches the requested queue bound. */
  getStream(options?: { maxQueuedChunks?: number }): ReadableStream<Float32Array>;
};

/** Reusable definition. The key must identify all settings that affect processing. */
export type AudioProcessor = {
  readonly key: string;
  /** Create isolated state for one position in one pipeline. */
  create(): AudioProcessorSession;
};

type Chunks = readonly Float32Array[];

/** A serial, rate-preserving transform. Never mutate inputs or reuse returned buffers. */
export type AudioProcessorSession = {
  /** Initialize resources and observe cancellation throughout the session. */
  start(sampleRate: number, signal: AbortSignal): Promise<void> | void;
  /** Return zero or more chunks in playback order. */
  process(chunk: Float32Array): Chunks | Promise<Chunks>;
  /** Emit the remaining samples on normal end only. */
  flush(): Chunks | Promise<Chunks>;
  /** Release resources, including after incomplete startup or interrupted inference. */
  dispose(): Promise<void> | void;
};

/** A shared live output. The caller still owns the input source. */
export type ProcessedAudio = AudioSource & {
  /** Resolves after shutdown, or rejects on processing or cleanup failure. */
  readonly done: Promise<void>;
  /** Cancel this pipeline and discard unfinished work. Safe to repeat. */
  stop(): Promise<void>;
};

const queueLimit = 512;

/** Initialize independent sessions and begin reading on the first output subscription. */
export const processAudio = async (
  source: AudioSource,
  processors: readonly AudioProcessor[],
  options: { signal?: AbortSignal } = {}
): Promise<ProcessedAudio> => {
  const { sampleRate } = source;
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new RangeError('Invalid sample rate');
  const controller = new AbortController();
  const { signal } = controller;
  const cancel = () => controller.abort(options.signal?.reason);
  options.signal?.throwIfAborted();
  options.signal?.addEventListener('abort', cancel, { once: true });

  const sessions: AudioProcessorSession[] = [];
  const output = broadcast<Float32Array>();
  const ready = Promise.withResolvers<void>();
  const subscribed = Promise.withResolvers<void>();
  let requested = false;
  let reader: ReadableStreamDefaultReader<Float32Array> | undefined;

  // Remove the abort listener after each operation: a live session can run for hours.
  const wait = async <T>(pending: Promise<T>): Promise<T> => {
    const aborted = Promise.withResolvers<never>();
    const interrupt = () => aborted.reject(signal.reason);
    signal.addEventListener('abort', interrupt, { once: true });
    if (signal.aborted) interrupt();
    try {
      return await Promise.race([pending, aborted.promise]);
    } finally {
      signal.removeEventListener('abort', interrupt);
    }
  };

  const forward = async (chunks: Chunks, index: number): Promise<void> => {
    const stage = sessions[index];
    for (const chunk of chunks) {
      signal.throwIfAborted();
      if (!stage) {
        output.publish(chunk);
        // Give pending reads a turn when one input block produces many frames.
        if (chunks.length > 1) await Promise.resolve();
      } else {
        const result = stage.process(chunk);
        await forward(
          Array.isArray(result) ? result : await wait(Promise.resolve(result)),
          index + 1
        );
      }
    }
  };

  const run = async () => {
    let failure: { error: unknown } | undefined;
    try {
      for (const processor of processors) {
        signal.throwIfAborted();
        const session = processor.create();
        sessions.push(session);
        await wait(Promise.resolve(session.start(sampleRate, signal)));
      }
      signal.throwIfAborted();
      ready.resolve();
      await wait(subscribed.promise);
      signal.throwIfAborted();
      if (!reader) throw new Error('Missing input subscription');
      while (true) {
        const { value, done } = await wait(reader.read());
        if (done) break;
        await forward([value], 0);
      }
      for (const [index, session] of sessions.entries()) {
        signal.throwIfAborted();
        await forward(await wait(Promise.resolve(session.flush())), index + 1);
      }
    } catch (error) {
      if (!signal.aborted) failure = { error };
      controller.abort(error);
    }
    options.signal?.removeEventListener('abort', cancel);
    const release = async (fn: () => void | Promise<void>) => {
      try {
        await fn();
      } catch (error) {
        failure ??= { error };
      }
    };
    if (reader) {
      await release(() => reader?.cancel());
      reader.releaseLock();
    }
    for (const session of sessions.toReversed()) await release(() => session.dispose());
    output.finish(failure ?? (signal.aborted ? { error: signal.reason } : undefined));
    if (signal.aborted) ready.reject(failure ? failure.error : signal.reason);
    if (failure) throw failure.error;
  };

  const done = run();
  // Stream-only callers also receive failures through their reader.
  // oxlint-disable-next-line promise/prefer-await-to-then
  void done.catch(ready.reject);
  await ready.promise;
  return {
    sampleRate,
    done,
    getStream({ maxQueuedChunks = queueLimit } = {}) {
      const stream = output.subscribe({ maxQueuedChunks: Math.min(maxQueuedChunks, queueLimit) });
      if (!requested && !signal.aborted) {
        requested = true;
        try {
          reader = source.getStream({ maxQueuedChunks: queueLimit }).getReader();
          subscribed.resolve();
        } catch (error) {
          subscribed.reject(error);
        }
      }
      return stream;
    },
    stop() {
      controller.abort();
      return done;
    },
  };
};
