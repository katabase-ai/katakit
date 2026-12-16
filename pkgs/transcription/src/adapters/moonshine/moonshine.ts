import mitt from 'mitt';
import {
  GenericErrorEvent,
  LoadingEvent,
  ProvisionalSegmentEvent,
  SegmentEvent,
  TranscriberAdapter,
} from '../adapter';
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

export type MoonshineEvents = LoadingEvent &
  ProvisionalSegmentEvent &
  SegmentEvent &
  GenericErrorEvent;

export type MoonshineWorkerMessage = {
  [K in keyof MoonshineEvents]: { type: K; workerMessage: true } & MoonshineEvents[K];
}[keyof MoonshineEvents];

export const moonshine = ({
  arch,
}: {
  arch: MoonshineModelArch;
}): TranscriberAdapter<MoonshineEvents> => {
  const key = JSON.stringify({ arch });

  const modelArch = modelArchMap[arch];

  const create = () => {
    const emitter = mitt<MoonshineEvents>();

    const start = async (abortSignal: AbortSignal) => {
      const abortedPromise = getAbortSignalPromise(abortSignal);

      abortSignal.throwIfAborted();

      const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');

      abortSignal.throwIfAborted();

      const worker = new MoonshineWorker();

      try {
        const onMessage = ({ data }: MessageEvent<MoonshineWorkerMessage>) => {
          const { type: _type, workerMessage, ...payload } = data;
          // workerMessage is false for messages sent by Comlink
          if (!workerMessage) return;
          emitter.emit(data.type, payload);
        };
        worker.addEventListener('message', onMessage);

        abortSignal.addEventListener('abort', () => {
          // maybe this isn't needed if we call .terminate() anyway
          worker.removeEventListener('message', onMessage);
          worker.terminate();
        });

        const remote = wrap<MoonshineWorkerApi>(worker);

        const { addAudioChunk } = await Promise.race([
          remote.load(modelArch as any),
          abortedPromise,
        ]);

        abortSignal.throwIfAborted();

        return {
          addAudioChunk,
        };
      } catch (error) {
        worker.terminate();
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
