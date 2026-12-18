import mitt from 'mitt';
import type {
  GenericErrorEvent,
  LoadingEvent,
  ProvisionalSegmentEvent,
  SegmentEvent,
  TranscriberAdapter,
} from '../adapter';
import * as Vosk from 'vosk-browser';

const modelUrl =
  'https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz';

/** Vosk reports draft text and timed final segments, but no download byte counts. */
export type VoskEvents = LoadingEvent & ProvisionalSegmentEvent & SegmentEvent & GenericErrorEvent;

/** Stream mono PCM to Vosk Small US English. Optionally constrain recognition to phrases. */
export const vosk = (): TranscriberAdapter<VoskEvents> => {
  const key = JSON.stringify({ provider: 'vosk' });

  const create = () => {
    const emitter = mitt<VoskEvents>();

    const start = async (signal: AbortSignal) => {
      const model = await Vosk.createModel(modelUrl);

      signal.throwIfAborted();

      let recognizerSampleRate: number | undefined;
      let recognizer: Vosk.KaldiRecognizer | undefined;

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

        recognizer.on('result', message => {
          if (message.event !== 'result') {
            throw new Error('This should not happen');
          }

          for (const word of message.result.result) {
            emitter.emit('segment', {
              text: word.word,
              startMs: word.start * 1000,
              endMs: word.end * 1000,
            });
          }
        });

        recognizer.on('partialresult', message => {
          if (message.event !== 'partialresult') {
            throw new Error('This should not happen');
          }

          emitter.emit('provisionalSegment', {
            text: message.result.partial,
          });
        });

        return recognizer;
      };

      const addAudioChunk = (chunk: Float32Array, sampleRate: number) => {
        signal.throwIfAborted();

        const recognizer = getOrCreateRecognizer(sampleRate);
        recognizer.acceptWaveformFloat(chunk, sampleRate);
      };

      signal.addEventListener('abort', () => {
        recognizer?.remove();
        model?.terminate();
      });

      return { addAudioChunk };
    };

    return { emitter, start };
  };

  return { key, create };
};
