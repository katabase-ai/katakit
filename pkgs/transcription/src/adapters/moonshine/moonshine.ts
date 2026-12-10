import mitt from 'mitt';
import { TranscriptionAdapter } from '../adapter';

type InternalModelArch = 2 | 3 | 4 | 5;

export type MoonshineModelArch = 'tiny' | 'base' | 'small' | 'medium';

const modelArchMap = {
  tiny: 2,
  base: 3,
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
}): TranscriptionAdapter<MoonshineEvents> => {
  const modelArch = modelArchMap[arch];

  const emitter = mitt<MoonshineEvents>();

  let worker: Worker;

  const start = async () => {
    const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');

    worker = new MoonshineWorker();

    worker.onmessage = ({ data }: MessageEvent<ResMessage>) => {
      const { type: _type, ...payload } = data;
      emitter.emit(data.type, payload);
    };
    worker.postMessage({ type: 'load', arch: modelArch as any } satisfies ReqMessage);
  };

  const addAudioChunk = (chunk: Float32Array, sampleRate: number) => {
    worker.postMessage({ type: 'addAudioChunk', chunk, sampleRate } satisfies ReqMessage);
  };

  const stop = () => {
    worker.postMessage({ type: 'stop' } satisfies ReqMessage);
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
