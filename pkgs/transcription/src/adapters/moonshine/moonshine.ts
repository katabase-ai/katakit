import { ModelArch } from '@moonshine-ai/moonshine-wasm';
import mitt from 'mitt';
import { ReqMessage, ResMessage } from './moonshine.worker';
import { TranscriptionAdapter } from '../adapter';

type MoonshineEvent = {
  [M in ResMessage as M['type']]: Omit<M, 'type'>;
};

export const moonshine = (arch: ModelArch): TranscriptionAdapter<MoonshineEvent> => {
  const emitter = mitt<MoonshineEvent>();

  let worker: Worker;

  const start = async () => {
    const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');

    worker = new MoonshineWorker();

    worker.onmessage = ({ data }: MessageEvent<ResMessage>) => {
      const { type: _type, ...payload } = data;
      emitter.emit(data.type, payload);
    };
    worker.postMessage({ type: 'load', arch } satisfies ReqMessage);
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
