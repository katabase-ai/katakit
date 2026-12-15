import mitt from 'mitt';
import {
  GenericErrorEvent,
  LoadingEvent,
  ProvisionalSegmentEvent,
  SegmentEvent,
  TranscriberAdapter,
} from '../adapter';
import { wrap, Remote } from 'comlink';
import { type MoonshineWorkerApi } from './moonshine.worker';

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
  [K in keyof MoonshineEvents]: { type: K } & MoonshineEvents[K];
}[keyof MoonshineEvents];

export const moonshine = ({
  arch,
}: {
  arch: MoonshineModelArch;
}): TranscriberAdapter<MoonshineEvents> => {
  const modelArch = modelArchMap[arch];

  const emitter = mitt<MoonshineEvents>();

  let worker: Worker;
  let remote: Remote<MoonshineWorkerApi>;

  const start = async () => {
    const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');

    worker = new MoonshineWorker();
    worker.onmessage = ({ data }: MessageEvent<MoonshineWorkerMessage>) => {
      const { type: _type, ...payload } = data;
      emitter.emit(data.type, payload);
    };

    remote = wrap<MoonshineWorkerApi>(worker);
    await remote.loadTranscriber(modelArch as any);
  };

  const addAudioChunk = (chunk: Float32Array, sampleRate: number) => {
    remote.addAudioChunk(chunk, sampleRate);
  };

  const stop = async () => {
    try {
      await remote.stop();
    } finally {
      worker.terminate();
    }
  };

  const key = JSON.stringify({ arch });

  return {
    key,
    start,
    addAudioChunk,
    stop,
    emitter,
  };
};
