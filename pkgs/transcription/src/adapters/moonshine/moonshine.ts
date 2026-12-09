import { ModelArch } from '@moonshine-ai/moonshine-wasm';
import mitt from 'mitt';
import { ReqMessage, ResMessage } from './moonshine.worker';

type MoonshineEvent = {
  [M in ResMessage as M['type']]: Omit<M, 'type'>;
};

export const createMoonshineTranscriber = async (arch: ModelArch) => {
  const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');

  const worker = new MoonshineWorker();

  const emitter = mitt<MoonshineEvent>();

  worker.onmessage = ({ data }: MessageEvent<ResMessage>) => {
    const { type: _type, ...payload } = data;
    emitter.emit(data.type, payload);
  };
  worker.postMessage({ type: 'load', arch } satisfies ReqMessage);

  const stop = () => {
    worker.postMessage({ type: 'stop' } satisfies ReqMessage);
  };

  return {
    stop,
    emitter,
  };
};
