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

// A blocked processor or read must not prevent stop(). Remove each listener
// as soon as the operation settles, even on a long-running microphone stream.
const interruptible = async <T>(pending: Promise<T>, signal: AbortSignal): Promise<T> => {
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

type Reader = ReadableStreamDefaultReader<Float32Array>;
type Failure = { error: unknown };

// Drain each block through the remaining stages before reading the next block.
const processStream = async (
  reader: Reader,
  sessions: AudioProcessorSession[],
  publish: (chunk: Float32Array) => void,
  signal: AbortSignal
) => {
  const forward = async (chunks: Chunks, index: number): Promise<void> => {
    const stage = sessions[index];
    for (const chunk of chunks) {
      signal.throwIfAborted();
      if (stage) {
        const result = stage.process(chunk);
        const next = Array.isArray(result)
          ? result
          : await interruptible(Promise.resolve(result), signal);
        await forward(next, index + 1);
      } else {
        publish(chunk);
        // Give readers a turn when one block produces many frames.
        if (chunks.length > 1) await Promise.resolve();
      }
    }
  };

  while (true) {
    signal.throwIfAborted();
    const { value, done } = await interruptible(reader.read(), signal);
    if (done) break;
    await forward([value], 0);
  }
  // Only normal EOF flushes. A stage's tail still needs downstream processing.
  for (const [index, session] of sessions.entries()) {
    signal.throwIfAborted();
    const tail = await interruptible(Promise.resolve(session.flush()), signal);
    await forward(tail, index + 1);
  }
};

// Attempt every release in reverse acquisition order and preserve the first error.
const releaseResources = async (sessions: AudioProcessorSession[], reader?: Reader) => {
  let failure: Failure | undefined;
  const release = async (fn: () => void | Promise<void>) => {
    try {
      await fn();
    } catch (error) {
      failure ??= { error };
    }
  };
  if (reader) {
    await release(() => reader.cancel());
    await release(() => reader.releaseLock());
  }
  for (const session of sessions.toReversed()) await release(() => session.dispose());
  return failure;
};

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
  try {
    for (const processor of processors) {
      signal.throwIfAborted();
      const session = processor.create();
      sessions.push(session);
      await interruptible(Promise.resolve(session.start(sampleRate, signal)), signal);
    }
    signal.throwIfAborted();
  } catch (error) {
    options.signal?.removeEventListener('abort', cancel);
    controller.abort(error);
    await releaseResources(sessions);
    throw error;
  }

  const output = broadcast<Float32Array>();
  const subscription = Promise.withResolvers<Reader>();
  let reader: Reader | undefined;
  const run = async () => {
    let failure: Failure | undefined;
    try {
      const input = await interruptible(subscription.promise, signal);
      await processStream(input, sessions, output.publish, signal);
    } catch (error) {
      if (!signal.aborted) failure = { error };
      controller.abort(error);
    }
    options.signal?.removeEventListener('abort', cancel);
    const cleanupFailure = await releaseResources(sessions, reader);
    failure ??= cleanupFailure;
    output.finish(failure ?? (signal.aborted ? { error: signal.reason } : undefined));
    if (failure) throw failure.error;
  };

  const done = run();
  // Stream-only callers also receive failures through their reader.
  // oxlint-disable-next-line promise/prefer-await-to-then
  void done.catch(() => {});
  // Subscribe synchronously so a live source cannot lose its first block.
  let requested = false;
  return {
    sampleRate,
    done,
    getStream({ maxQueuedChunks = queueLimit } = {}) {
      const stream = output.subscribe({ maxQueuedChunks: Math.min(maxQueuedChunks, queueLimit) });
      if (!requested && !signal.aborted) {
        requested = true;
        try {
          reader = source.getStream({ maxQueuedChunks: queueLimit }).getReader();
          subscription.resolve(reader);
        } catch (error) {
          subscription.reject(error);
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
