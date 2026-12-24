import mitt from 'mitt';
import type {
  GenericErrorEvent,
  LoadingEvent,
  ProvisionalSegmentEvent,
  SegmentEvent,
  TranscriberAdapter,
  TurnEndEvent,
} from '../adapter';
import { createTurnEndTimer, resolveTurnSilenceMs } from '../endpointing';
import type * as Vosk from 'vosk-browser';
import { getAbortSignalPromise } from '../AbortSignal';

const modelUrl =
  'https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz';

/** Vosk reports drafts, timed final words and turn boundaries, but no download byte counts. */
export type VoskEvents = LoadingEvent &
  ProvisionalSegmentEvent &
  SegmentEvent &
  TurnEndEvent &
  GenericErrorEvent;

const loadModel = async (signal: AbortSignal) => {
  // Keep the embedded WASM worker out of pages that offer Vosk but run another adapter.
  const { Model } = await import('vosk-browser');
  signal.throwIfAborted();
  const model = new Model(modelUrl);

  const { promise, resolve, reject } = Promise.withResolvers<Vosk.Model>();

  model.on('load', message => {
    if (message.event !== 'load') {
      throw new Error('This should not happen');
    }
    if (message.result) {
      resolve(model);
    } else {
      reject(new Error('Failed to load model'));
    }
  });

  model.on('error', message => {
    if (message.event !== 'error') {
      throw new Error('This should not happen');
    }
    reject(new Error(message.error));
  });

  try {
    await Promise.race([promise, getAbortSignalPromise(signal)]);
    signal.throwIfAborted();
    return model;
  } catch (error) {
    // escape hatch, because this is a private field,
    // and model.terminate() breaks while loading.
    (model as unknown as { worker: Worker }).worker.terminate();
    throw error;
  }
};

/** Stream mono PCM to Vosk Small US English and detect turns across final words. */
export const vosk = ({
  turnSilenceMs,
}: {
  /** Milliseconds without another final segment before `turnEnd` (default 1400). */
  turnSilenceMs?: number;
} = {}): TranscriberAdapter<VoskEvents> => {
  const silenceMs = resolveTurnSilenceMs(turnSilenceMs);
  const key = JSON.stringify({ provider: 'vosk', turnSilenceMs: silenceMs });

  const create = () => {
    const emitter = mitt<VoskEvents>();

    const start = async (signal: AbortSignal) => {
      signal.throwIfAborted();

      const model = await loadModel(signal);

      let recognizerSampleRate: number | undefined;
      let recognizer: Vosk.KaldiRecognizer | undefined;
      let previousProvisionalText: string | undefined;

      if (signal.aborted) {
        model.terminate();
        throw signal.reason;
      }

      const turnTimer = createTurnEndTimer(silenceMs, () => emitter.emit('turnEnd'));
      signal.addEventListener('abort', () => {
        turnTimer.cancel();
        recognizer?.remove();
        model.terminate();
      });

      const getOrCreateRecognizer = (sampleRate: number) => {
        if (recognizer) {
          if (recognizerSampleRate !== sampleRate) {
            throw new Error(
              `Recognizer sample rate mismatch: expected ${recognizerSampleRate}, got ${sampleRate}`
            );
          }
          return recognizer;
        }
        recognizerSampleRate = sampleRate;
        recognizer = new model.KaldiRecognizer(sampleRate);
        recognizer.setWords(true);

        recognizer.on('result', message => {
          signal.throwIfAborted();

          if (message.event !== 'result') {
            throw new Error('This should not happen');
          }

          previousProvisionalText = undefined;

          const words = message.result.result;
          if (!words?.length) return;
          turnTimer.reset();
          for (const word of words) {
            if (signal.aborted) break;
            emitter.emit('segment', {
              text: word.word,
              startMs: word.start * 1000,
              endMs: word.end * 1000,
            });
          }
        });

        recognizer.on('partialresult', message => {
          signal.throwIfAborted();

          if (message.event !== 'partialresult') {
            throw new Error('This should not happen');
          }

          if (previousProvisionalText !== message.result.partial) {
            previousProvisionalText = message.result.partial;
            emitter.emit('provisionalSegment', {
              text: message.result.partial,
            });
          }
        });

        recognizer.on('error', message => {
          signal.throwIfAborted();

          if (message.event !== 'error') {
            throw new Error('This should not happen');
          }

          emitter.emit('error', { error: new Error(message.error) });
        });

        return recognizer;
      };

      const addAudioChunk = (chunk: Float32Array, sampleRate: number) => {
        signal.throwIfAborted();

        const recognizer = getOrCreateRecognizer(sampleRate);
        recognizer.acceptWaveformFloat(chunk, sampleRate);
      };

      return { addAudioChunk };
    };

    return { emitter, start };
  };

  return { key, create };
};
