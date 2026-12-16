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

  let worker: Worker | undefined;
  let remote: Remote<MoonshineWorkerApi> | undefined;
  let ready = false;
  let closed = false;
  let closing: Promise<void> | undefined;
  let cancelStartup: (() => void) | undefined;
  let pendingAudio = Promise.resolve();

  const start = async () => {
    if (closed) throw new DOMException('Transcriber stopped', 'AbortError');
    const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');
    if (closed) throw new DOMException('Transcriber stopped', 'AbortError');

    worker = new MoonshineWorker();
    worker.onmessage = ({ data }: MessageEvent<MoonshineWorkerMessage>) => {
      const { type: _type, workerMessage, ...payload } = data;
      // workerMessage is false for messages sent by Comlink
      if (!workerMessage) return;
      emitter.emit(data.type, payload);
    };

    remote = wrap<MoonshineWorkerApi>(worker);
    const cancelled = new Promise<never>((_resolve, reject) => {
      cancelStartup = () => reject(new DOMException('Transcriber stopped', 'AbortError'));
    });
    try {
      await Promise.race([remote.loadTranscriber(modelArch as any), cancelled]);
      if (closed) throw new DOMException('Transcriber stopped', 'AbortError');
      ready = true;
    } catch (error) {
      worker?.terminate();
      worker = undefined;
      throw error;
    } finally {
      cancelStartup = undefined;
    }
  };

  const addAudioChunk = (chunk: Float32Array, sampleRate: number) => {
    if (closed || !ready || !remote) return;
    const previous = pendingAudio;
    const current = (async () => {
      await previous;
      await remote!.addAudioChunk(chunk, sampleRate);
    })();
    pendingAudio = current;
    void (async () => {
      try {
        await current;
      } catch (error) {
        emitter.emit('error', { error: error instanceof Error ? error : new Error(String(error)) });
      }
    })();
  };

  /** Cancel startup without waiting for a download; drain submitted PCM before shutdown. */
  const stop = () => {
    if (closing) return closing;
    closed = true;
    cancelStartup?.();
    closing = (async () => {
      try {
        if (ready && remote) {
          await pendingAudio;
          await remote.stop();
        }
      } finally {
        worker?.terminate();
        worker = undefined;
      }
    })();
    return closing;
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
