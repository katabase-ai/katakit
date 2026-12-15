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
  [K in keyof MoonshineEvents]: { type: K; workerMessage: true } & MoonshineEvents[K];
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

    // TEST-ONLY: widen the pre-worker cleanup window on the temporary preview branch.
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('startRaceDelay')
    ) {
      await new Promise<void>(resolve => window.setTimeout(resolve, 3_000));
    }

    worker = new MoonshineWorker();
    worker.onmessage = ({ data }: MessageEvent<MoonshineWorkerMessage>) => {
      const { type: _type, workerMessage, ...payload } = data;
      // workerMessage is false for messages sent by Comlink
      if (!workerMessage) return;
      emitter.emit(data.type, payload);
    };

    remote = wrap<MoonshineWorkerApi>(worker);
    await remote.loadTranscriber(modelArch as any);
  };

  const addAudioChunk = async (chunk: Float32Array, sampleRate: number) => {
    await remote.addAudioChunk(chunk, sampleRate);
  };

  /**
   * TODO: Make stop safe during startup and on repeated calls. If the worker
   * import is still pending, cancel startup so it cannot leave a worker running.
   * If the model is loading, allow shutdown without waiting for the download.
   */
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
