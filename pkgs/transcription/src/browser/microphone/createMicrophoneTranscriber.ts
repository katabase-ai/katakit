import { createBrowserRecognitionEngine } from '../createBrowserEngine';
import type { BrowserTranscriberOptions } from '../createBrowserTranscriber';
import { checkBrowserSupport } from '../support';
import { defaultTranscriptionAssetsBaseUrl, transcriptionAssetUrl } from '../assetUrls';
import { createMicrophoneCapture } from './capture';
import { createTranscriber } from '../../lifecycle/createTranscriber';
import { transcriptionError } from '../../lifecycle/errors';
import { defaultTranscriptionModel } from '../catalog';
import type { Transcriber, TranscriptionEngine } from '../../lifecycle/types';
import type { AudioSource } from '@katakit/transcript-ingestion/types';

export type MicrophoneOptions = BrowserTranscriberOptions & {
  /** Approximate activity in [0, 1], emitted roughly ten times per second. */
  onLevel?: (level: number) => void;
};

export type MicrophoneTranscriber = Omit<Transcriber, 'write'>;

/** Capture is an engine adapter: the PCM transcriber owns the only lifecycle. */
export const createMicrophoneTranscriber = (options: MicrophoneOptions): MicrophoneTranscriber => {
  let disposed = false;
  let source: AudioSource | undefined;
  let explicitOrigin = false;
  let sourceDelivered = false;
  const lifetime = new AbortController();
  const recognitionEngine = createBrowserRecognitionEngine(options);
  const engine: TranscriptionEngine = async events => {
    checkBrowserSupport(options.model ?? defaultTranscriptionModel, true);
    const model = await recognitionEngine(events);
    let capture: ReturnType<typeof createMicrophoneCapture> | undefined;
    return {
      start: async sourceId => {
        await model.start(sourceId);
        let energy = 0;
        let count = 0;
        capture = createMicrophoneCapture(
          transcriptionAssetUrl(
            options.assetsBaseUrl ?? defaultTranscriptionAssetsBaseUrl,
            'microphone-worklet.js'
          ),
          (audio, sampleRate) => {
            if (!sourceDelivered && source) {
              // Permission/model startup are outside the audio timeline. The first PCM
              // delivery supplies an estimate of offset zero, including its buffer duration.
              if (!explicitOrigin)
                source = {
                  ...source,
                  startedAt: new Date(Date.now() - (audio.length / sampleRate) * 1000),
                  meta: {
                    timing:
                      'Estimated from first PCM delivery minus buffer duration; capture and messaging latency are not measured.',
                  },
                };
              sourceDelivered = true;
              if (!disposed) options.onAudioSource?.(source);
            }
            if (!disposed && options.onLevel) {
              for (const sample of audio) energy += sample * sample;
              count += audio.length;
              if (count >= sampleRate / 10) {
                options.onLevel(
                  Math.min(1, Math.max(0, (Math.sqrt(energy / count) - 0.003) / 0.12))
                );
                energy = 0;
                count = 0;
              }
            }
            model.write(audio, sampleRate);
          },
          events.onError
        );
        try {
          await capture.start(lifetime.signal);
        } catch (error) {
          const named = error as { name?: string };
          throw transcriptionError(
            error,
            named.name === 'NotAllowedError'
              ? 'microphone-permission-denied'
              : named.name === 'NotFoundError'
                ? 'microphone-unavailable'
                : 'recognition-failed'
          );
        }
      },
      write: model.write,
      stop: async () => {
        try {
          await capture?.stop();
        } finally {
          capture = undefined;
          try {
            await model.stop();
          } finally {
            if (!disposed) options.onLevel?.(0);
          }
        }
      },
      close: model.close,
    };
  };
  const transcriber = createTranscriber({
    ...options,
    engine,
    onAudioSource: next => {
      source = next;
      sourceDelivered = false;
    },
  });
  return {
    load: transcriber.load,
    start: startOptions => {
      explicitOrigin = startOptions?.audioSource !== undefined;
      return transcriber.start(startOptions);
    },
    stop: transcriber.stop,
    dispose: () => {
      disposed = true;
      lifetime.abort();
      return transcriber.dispose();
    },
  };
};
