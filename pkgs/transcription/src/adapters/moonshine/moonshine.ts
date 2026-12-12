import mitt from 'mitt';
import { TranscriberAdapter } from '../adapter';
import { captureTraceEnabled, traceCapture } from '../../captureTrace';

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
  let audioChunks = 0;
  let droppedChunks = 0;
  let lastLoadingPercent = -20;
  const traceAudio = captureTraceEnabled();

  const start = async () => {
    // A stop during the async import must not create a worker after cleanup.
    const currentGeneration = ++generation;
    const startedAt = performance.now();
    traceCapture('moonshine.worker.import.start', { arch, generation: currentGeneration });
    try {
      const { default: MoonshineWorker } = await import('./moonshine.worker?worker&inline');
      if (currentGeneration !== generation) {
        traceCapture('moonshine.worker.import.cancelled', { generation: currentGeneration });
        return;
      }

      worker = new MoonshineWorker();
      traceCapture('moonshine.worker.created', {
        generation: currentGeneration,
        elapsedMs: Math.round(performance.now() - startedAt),
      });
      if (captureTraceEnabled()) {
        worker.addEventListener('error', () => traceCapture('moonshine.worker.error'));
        worker.addEventListener('messageerror', () =>
          traceCapture('moonshine.worker.message-error')
        );
      }
      worker.onmessage = ({ data }: MessageEvent<ResMessage>) => {
        if (data.type === 'loading') {
          const percent = data.total ? Math.round((data.loaded / data.total) * 100) : 0;
          if (
            percent > lastLoadingPercent &&
            (percent >= lastLoadingPercent + 20 || percent === 100)
          ) {
            traceCapture('moonshine.worker.loading', { percent });
            lastLoadingPercent = percent;
          }
        } else {
          traceCapture('moonshine.worker.message', {
            type: data.type,
            ...(data.type === 'error' ? { errorName: data.error?.name } : {}),
          });
        }
        const { type: _type, ...payload } = data;
        emitter.emit(data.type, payload);
      };
      worker.postMessage({ type: 'load', arch: modelArch as any } satisfies ReqMessage);
      traceCapture('moonshine.worker.load.sent', { arch });
    } catch (error) {
      traceCapture('moonshine.worker.start.failed', {
        errorName: error instanceof Error ? error.name : 'Unknown',
      });
      throw error;
    }
  };

  const addAudioChunk = (chunk: Float32Array, sampleRate: number) => {
    if (traceAudio) {
      if (worker) {
        audioChunks++;
        if (audioChunks === 1 || audioChunks % 200 === 0)
          traceCapture('moonshine.audio.sent', {
            audioChunks,
            sampleRate,
            chunkSamples: chunk.length,
          });
      } else {
        droppedChunks++;
        if (droppedChunks === 1 || droppedChunks % 200 === 0)
          traceCapture('moonshine.audio.dropped', { droppedChunks, sampleRate });
      }
    }
    worker?.postMessage({ type: 'addAudioChunk', chunk, sampleRate } satisfies ReqMessage);
  };

  const stop = () => {
    traceCapture('moonshine.worker.stop', {
      workerExists: !!worker,
      generation,
      audioChunks,
      droppedChunks,
    });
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
