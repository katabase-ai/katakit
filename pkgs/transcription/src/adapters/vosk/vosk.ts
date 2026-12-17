import mitt from 'mitt';
import type {
  GenericErrorEvent,
  LoadingEvent,
  ProvisionalSegmentEvent,
  SegmentEventData,
  TranscriberAdapter,
} from '../adapter';
import { loadSdk, type Recognizer, type RecognitionResult } from './sdk';

/** Final word with provider confidence and offsets in milliseconds from the start of audio. */
export type VoskWord = { text: string; startMs: number; endMs: number; confidence: number };

/** Vosk reports draft text and timed final segments, but no download byte counts. */
export type VoskEvents = LoadingEvent &
  ProvisionalSegmentEvent &
  GenericErrorEvent & {
    segment: SegmentEventData & { words: VoskWord[] };
  };

const toSegment = (result: RecognitionResult) => {
  const words = (result.result ?? []).map(({ word, start, end, conf }) => ({
    text: word,
    startMs: start * 1000,
    endMs: end * 1000,
    confidence: conf,
  }));
  const first = words[0];
  const last = words.at(-1);
  if (!first || !last) return;
  return { text: result.text, startMs: first.startMs, endMs: last.endMs, words };
};

/** Stream mono PCM to Vosk Small US English. Optionally constrain recognition to phrases. */
export const vosk = ({ grammar }: { grammar?: readonly string[] } = {}) => {
  const phrases = grammar?.length ? JSON.stringify(grammar) : undefined;

  const create = () => {
    const emitter = mitt<VoskEvents>();

    const start = async (signal: AbortSignal) => {
      const model = await loadSdk(signal);
      let recognizer: Recognizer | undefined;
      let inputRate: number | undefined;
      let closed = false;
      let draft = '';
      let pending = 0;
      let finishing: Promise<void> | undefined;
      let complete: (() => void) | undefined;
      let rejectPending: ((reason: unknown) => void) | undefined;

      const close = () => {
        if (closed) return;
        closed = true;
        signal.removeEventListener('abort', abort);
        model.worker.terminate();
      };
      const abort = () => {
        close();
        rejectPending?.(signal.reason);
      };
      const fail = (error: Error) => {
        if (closed) return;
        close();
        rejectPending?.(error);
        emitter.emit('error', { error });
      };

      await new Promise<void>((resolve, reject) => {
        rejectPending = reject;
        if (signal.aborted) return abort();
        signal.addEventListener('abort', abort, { once: true });
        model.worker.addEventListener('error', event => fail(new Error(event.message)));
        model.on('error', ({ error }) => fail(new Error(error)));
        model.on('load', ({ result }) => {
          if (!result) return fail(new Error('Vosk model failed to load'));
          rejectPending = undefined;
          resolve();
        });
      });
      signal.throwIfAborted();

      const createRecognizer = (sampleRate: number) => {
        const instance = new model.KaldiRecognizer(sampleRate, phrases);
        instance.setWords(true);
        instance.on('error', ({ error }) => fail(new Error(error)));
        instance.on('partialresult', ({ result }) => {
          if (closed) return;
          pending--;
          if (draft === result.partial) return;
          draft = result.partial;
          emitter.emit('provisionalSegment', { text: draft });
        });
        instance.on('result', ({ result }) => {
          if (closed) return;
          pending--;
          draft = '';
          if (result.text) {
            const segment = toSegment(result);
            if (!segment) return fail(new Error('Vosk returned text without word timings'));
            emitter.emit('segment', segment);
          }
          if (pending === 0 && complete) {
            close();
            complete();
          }
        });
        return instance;
      };

      const addAudioChunk = async (samples: Float32Array, sampleRate: number) => {
        signal.throwIfAborted();
        if (closed || finishing) throw new Error('Vosk session has ended');
        if (!samples.length) return;
        if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error('Invalid sample rate');
        // The SDK silently recreates the recognizer and resets timestamps on a rate change.
        inputRate ??= sampleRate;
        if (sampleRate !== inputRate) throw new Error('Vosk requires a constant sample rate');
        try {
          recognizer ??= createRecognizer(sampleRate);
          recognizer.acceptWaveformFloat(samples, sampleRate);
          pending++;
        } catch (error) {
          fail(error instanceof Error ? error : new Error(String(error)));
          throw error;
        }
      };

      // 0.0.8 replies once per chunk, in order. The flush reply uses the same
      // "result" event as a natural endpoint, so wait for all queued replies.
      const finish = () => {
        if (finishing) return finishing;
        if (closed) return Promise.resolve();
        if (!recognizer) {
          close();
          return Promise.resolve();
        }
        finishing = new Promise<void>((resolve, reject) => {
          complete = resolve;
          rejectPending = reject;
        });
        pending++;
        try {
          recognizer.retrieveFinalResult();
        } catch (error) {
          fail(error instanceof Error ? error : new Error(String(error)));
        }
        return finishing;
      };

      return { addAudioChunk, finish };
    };

    return { emitter, start };
  };

  return { key: `vosk:${phrases ?? ''}`, create } satisfies TranscriberAdapter<VoskEvents>;
};
