import type {
  TranscriptionState,
  EngineSession,
  TranscriptionCallbacks,
  TranscriptionSegment,
  TranscriptionTurn,
  Transcriber,
  TranscriptionEngine,
} from './types';
import { TranscriptionError, transcriptionError } from './errors';
export { TranscriptionError } from './errors';
export type { TranscriptionErrorCode } from './errors';
export { projectUtteranceWords } from './words';
export type { TranscriptionWord } from './words';

export type {
  TranscriptionSegment,
  TranscriptionState,
  TranscriptionCallbacks,
  TranscriptionTurn,
  Transcriber,
  TranscriptionEngine,
  EngineEvents,
  EngineSession,
} from './types';

/** Owns recognition resources; the caller owns its audio source and feeds mono PCM. */
export const createTranscriber = (
  options: { engine: TranscriptionEngine } & TranscriptionCallbacks
): Transcriber => {
  let provider: EngineSession | undefined;
  let active = false;
  let disposed = false;
  let failure: TranscriptionError | undefined;
  let queue = Promise.resolve();
  let disposal: Promise<void> | undefined;
  let phase: TranscriptionState['phase'] = 'idle';

  const update = (state: TranscriptionState) => {
    phase = state.phase;
    if (!disposed) options.onState?.(state);
  };
  const serialize = (action: () => Promise<void>) => {
    const previous = queue;
    const result = (async () => {
      await previous;
      await action();
    })();
    queue = (async () => {
      try {
        await result;
      } catch {
        // Keep the lifecycle queue usable after a rejected operation.
      }
    })();
    return result;
  };
  const finish = async () => {
    if (!active) return;
    active = false;
    if (!failure) update({ phase: 'stopping' });
    try {
      await provider?.stop();
    } finally {
      options.onStop?.();
    }
    if (!failure) update({ phase: 'ready' });
  };
  const release = async () => {
    const current = provider;
    provider = undefined;
    await current?.close();
  };
  const cleanupFailure = async () => {
    if (!failure) return;
    try {
      try {
        await finish();
      } finally {
        await release();
      }
    } catch {
      // Preserve the original failure already reported through onState.
    }
  };
  const fail = (error: unknown) => {
    if (failure) return;
    failure = transcriptionError(
      error,
      phase === 'loading' ? 'model-load-failed' : 'recognition-failed'
    );
    update({ phase: 'error', error: failure });
    // Handle async failures even when no lifecycle operation follows them.
    void serialize(cleanupFailure);
  };
  const run = (action: () => Promise<void>) =>
    serialize(async () => {
      try {
        // A retry already in the queue must release the failed owner before loading another.
        if (failure) await cleanupFailure();
        await action();
      } catch (error) {
        const cause = transcriptionError(error, 'recognition-failed');
        fail(cause);
        throw cause;
      }
    });
  const load = async () => {
    if (disposed)
      throw new TranscriptionError(
        'disposed',
        'This transcriber has been disposed. Create a new instance.'
      );
    if (provider) return;
    failure = undefined;
    update({ phase: 'loading' });
    const events = {
      onProgress: (progress?: number) => {
        if (phase === 'loading') update({ phase: 'loading', progress });
      },
      onProvisional: (text: string) => {
        if (!disposed && !failure) options.onProvisional?.(text);
      },
      onFinal: (segment: TranscriptionSegment) => {
        if (!disposed && !failure) {
          try {
            options.onUtterance?.(segment);
          } finally {
            // A failing optional observer must not swallow the legacy final result.
            options.onFinal(segment);
          }
        }
      },
      onTurn: (turn: TranscriptionTurn) => {
        if (!disposed && !failure) options.onTurn?.(turn);
      },
      onError: fail,
    };
    try {
      provider = await options.engine(events);
    } catch (error) {
      throw transcriptionError(error, 'model-load-failed');
    }
    if (failure) throw failure;
    update({ phase: 'ready' });
  };

  return {
    load: () => run(load),
    start: startOptions =>
      run(async () => {
        if (disposed)
          throw new TranscriptionError(
            'disposed',
            'This transcriber has been disposed. Create a new instance.'
          );
        if (active) return;
        await load();
        if (disposed) return;
        update({ phase: 'starting' });
        active = true;
        await provider!.start(startOptions?.sourceId ?? crypto.randomUUID());
        if (failure) throw failure;
        update({ phase: 'running' });
      }),
    write: (audio, sampleRate) => {
      if (disposed) throw new TranscriptionError('disposed', 'This transcriber has been disposed.');
      if (!active || failure) return;
      try {
        if (!Number.isFinite(sampleRate) || sampleRate <= 0)
          throw new TranscriptionError(
            'audio-format-unsupported',
            'sampleRate must be a positive number'
          );
        provider!.write(audio, sampleRate);
      } catch (error) {
        const cause = transcriptionError(error, 'recognition-failed');
        fail(cause);
        throw cause;
      }
    },
    stop: () => run(finish),
    dispose: () => {
      if (!disposed) update({ phase: 'disposed' });
      disposed = true;
      disposal ??= serialize(async () => {
        try {
          await finish();
        } finally {
          await release();
        }
      });
      return disposal;
    },
  };
};
