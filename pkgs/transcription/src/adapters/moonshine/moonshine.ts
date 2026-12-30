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
import { getAbortSignalPromise } from '../AbortSignal';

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
      const abortedPromise = getAbortSignalPromise(abortSignal);

      abortSignal.throwIfAborted();

      const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');

      abortSignal.throwIfAborted();

      const worker = new MoonshineWorker();
      const turnTimer = createTurnEndTimer(silenceMs, () => emitter.emit('turnEnd'));
      const dispose = () => {
        turnTimer.cancel();
        worker.terminate();
      };

      try {
        const onMessage = ({ data }: MessageEvent<MoonshineWorkerMessage>) => {
          const { type: _type, workerMessage, ...payload } = data;
          // workerMessage is false for messages sent by Comlink
          if (!workerMessage || abortSignal.aborted) return;
          if (data.type === 'segment') turnTimer.reset();
          emitter.emit(data.type, payload);
        };
        worker.addEventListener('message', onMessage);

        const remote = wrap<MoonshineWorkerApi>(worker);

        const { addAudioChunk } = await Promise.race([
          remote.load(modelArch as any),
          abortedPromise,
        ]);

        abortSignal.throwIfAborted();

        abortSignal.addEventListener('abort', dispose, { once: true });

        return {
          addAudioChunk,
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
