import mitt from 'mitt';
import type {
  GenericErrorEvent,
  LoadingEvent,
  ProvisionalSegmentEvent,
  SegmentEvent,
  TranscriberAdapter,
} from '../adapter';
import * as Vosk from 'vosk-browser';
import { getAbortSignalPromise } from '../AbortSignal';

const modelUrl =
  'https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz';

/** Vosk reports draft text and timed final segments, but no download byte counts. */
export type VoskEvents = LoadingEvent & ProvisionalSegmentEvent & SegmentEvent & GenericErrorEvent;

const loadModel = async (signal: AbortSignal) => {
  const model = new Vosk.Model(modelUrl);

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

/** Stream mono PCM to Vosk Small US English. Optionally constrain recognition to phrases. */
export const vosk = (): TranscriberAdapter<VoskEvents> => {
  const key = JSON.stringify({ provider: 'vosk' });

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

      signal.addEventListener('abort', () => {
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

          for (const word of message.result.result) {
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
