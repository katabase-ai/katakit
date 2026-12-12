import mitt from 'mitt';
import { TranscriberAdapter } from '../adapter';

type InternalModelArch = 2 | 4 | 5;

export type MoonshineModelArch = 'tiny' | 'small' | 'medium';

const modelArchMap = {
  tiny: 2,
  small: 4,
  medium: 5,
};

export type ReqMessage =
  | {
      type: 'load';
      arch: InternalModelArch;
    }
  | {
      type: 'addAudioChunk';
      chunk: Float32Array;
      sampleRate: number;
    }
  | {
      type: 'stop';
    };

export type ResMessage =
  | {
      type: 'loading';
      loaded: number;
      total: number;
    }
  | {
      type: 'provisionalSegment';
      text: string;
    }
  | {
      type: 'segment';
      text: string;
      startMs: number;
      endMs: number;
    }
  | {
      type: 'error';
      error: Error;
    };

export type MoonshineEvents = {
  [M in ResMessage as M['type']]: Omit<M, 'type'>;
};

export const moonshine = ({
  arch,
}: {
  arch: MoonshineModelArch;
}): TranscriberAdapter<MoonshineEvents> => {
  const modelArch = modelArchMap[arch];

  const emitter = mitt<MoonshineEvents>();

  let worker: Worker | undefined;
  let generation = 0;

  const start = async () => {
    // A stop during the async import must not create a worker after cleanup.
    const currentGeneration = ++generation;
    const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');
    if (currentGeneration !== generation) return;

    worker = new MoonshineWorker();

    worker.onmessage = ({ data }: MessageEvent<ResMessage>) => {
      const { type: _type, ...payload } = data;
      emitter.emit(data.type, payload);
    };
    worker.postMessage({ type: 'load', arch: modelArch as any } satisfies ReqMessage);
  };

  const addAudioChunk = (chunk: Float32Array, sampleRate: number) => {
    worker?.postMessage({ type: 'addAudioChunk', chunk, sampleRate } satisfies ReqMessage);
  };

  const stop = () => {
    generation++;
    worker?.postMessage({ type: 'stop' } satisfies ReqMessage);
    worker = undefined;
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
