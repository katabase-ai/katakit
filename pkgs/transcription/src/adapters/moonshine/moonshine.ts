import mitt from 'mitt';
import {
  GenericErrorEvent,
  LoadingEvent,
  ProvisionalSegmentEvent,
  SegmentEvent,
  TranscriberAdapter,
  TurnEndEvent,
} from '../adapter';
import { createTurnEndTimer, resolveTurnSilenceMs } from '../endpointing';
import { wrap } from 'comlink';
import { type MoonshineWorkerApi } from './moonshine.worker';

type InternalModelArch = 2 | 4 | 5;

export type MoonshineModelArch = 'tiny' | 'small' | 'medium';

const modelArchMap = {
  tiny: 2,
  small: 4,
  medium: 5,
} satisfies Record<MoonshineModelArch, InternalModelArch>;

type WorkerEvents = LoadingEvent & ProvisionalSegmentEvent & SegmentEvent & GenericErrorEvent;

/** Worker recognition events plus turn boundaries detected by the session. */
export type MoonshineEvents = WorkerEvents & TurnEndEvent;

export type MoonshineWorkerMessage = {
  [K in keyof WorkerEvents]: { type: K; workerMessage: true } & WorkerEvents[K];
}[keyof WorkerEvents];

/** Stream PCM to Moonshine and emit `turnEnd` after silence between final lines. */
export const moonshine = ({
  arch,
  turnSilenceMs,
}: {
  arch: MoonshineModelArch;
  /** Milliseconds without another final segment before `turnEnd` (default 1400). */
  turnSilenceMs?: number;
}): TranscriberAdapter<MoonshineEvents> => {
  const silenceMs = resolveTurnSilenceMs(turnSilenceMs);
  const key = JSON.stringify({ arch, turnSilenceMs: silenceMs });

  const modelArch = modelArchMap[arch];

  const create = () => {
    const emitter = mitt<MoonshineEvents>();

    const start = async (abortSignal: AbortSignal) => {
      abortSignal.throwIfAborted();

      const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');

      abortSignal.throwIfAborted();

      const worker = new MoonshineWorker();
      // Terminating a worker doesn't settle Comlink calls. Reject only the
      // outstanding ones, without retaining a promise reaction per PCM frame.
      const pending = new Set<(reason: unknown) => void>();
      const command = async (work: Promise<void>) => {
        const interrupted = Promise.withResolvers<never>();
        pending.add(interrupted.reject);
        try {
          await Promise.race([work, interrupted.promise]);
        } finally {
          pending.delete(interrupted.reject);
        }
      };
      const turnTimer = createTurnEndTimer(silenceMs, () => emitter.emit('turnEnd'));
      let failure: Error | undefined;
      let disposed = false;
      const dispose = () => {
        if (disposed) return;
        disposed = true;
        abortSignal.removeEventListener('abort', dispose);
        for (const reject of pending) reject(failure ?? abortSignal.reason);
        turnTimer.cancel();
        worker.terminate();
      };
      abortSignal.addEventListener('abort', dispose, { once: true });
      worker.addEventListener('error', event => {
        if (disposed) return;
        failure = new Error(event.message || 'Moonshine worker failed');
        dispose();
        emitter.emit('error', { error: failure });
      });

      try {
        const onMessage = ({ data }: MessageEvent<MoonshineWorkerMessage>) => {
          const { type: _type, workerMessage, ...payload } = data;
          // workerMessage is false for messages sent by Comlink
          if (!workerMessage || disposed) return;
          if (data.type === 'segment') turnTimer.reset();
          emitter.emit(data.type, payload);
        };
        worker.addEventListener('message', onMessage);

        const remote = wrap<MoonshineWorkerApi>(worker);

        await command(remote.load(modelArch));

        abortSignal.throwIfAborted();

        let finishing: Promise<void> | undefined;
        const finish = async () => {
          try {
            await command(remote.finish());
            abortSignal.throwIfAborted();
            turnTimer.finish();
          } finally {
            finishing = undefined;
          }
        };
        return {
          addAudioChunk(chunk: Float32Array, sampleRate: number) {
            abortSignal.throwIfAborted();
            if (failure) throw failure;
            if (finishing) throw new Error('Await finish before starting another recording');
            return command(remote.addAudioChunk(chunk, sampleRate));
          },
          finish() {
            abortSignal.throwIfAborted();
            if (failure) throw failure;
            return (finishing ??= finish());
          },
        };
      } catch (error) {
        dispose();
        throw error;
      }
    };

    return {
      emitter,
      start,
    };
  };

  return {
    key,
    create,
  };
};
