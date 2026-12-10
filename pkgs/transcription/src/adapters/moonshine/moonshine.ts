import { ModelArch } from '@moonshine-ai/moonshine-wasm';
import mitt from 'mitt';
import { ReqMessage, ResMessage } from './moonshine.worker';
import { TranscriptionAdapter } from '../adapter';

type MoonshineEvent = {
  [M in ResMessage as M['type']]: Omit<M, 'type'>;
};

export const createMoonshineTranscriber = async (
  arch: ModelArch
): Promise<TranscriptionAdapter<MoonshineEvent>> => {
  const emitter = mitt<MoonshineEvent>();

  const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');

  let worker: Worker;

  const start = () => {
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

  return {
    start,
    addAudioChunk,
    stop,
    emitter,
  };
};
