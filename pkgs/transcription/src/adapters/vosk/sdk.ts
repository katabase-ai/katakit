import { getAbortSignalPromise } from '../AbortSignal';

const sdkUrl = 'https://cdn.jsdelivr.net/npm/vosk-browser@0.0.8/+esm';
const modelUrl =
  'https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz';

type Word = { word: string; start: number; end: number; conf: number };
type Failure = { error: string };
export type RecognitionResult = { text: string; result?: Word[] };
export type RecognizerEvents = {
  error: Failure;
  partialresult: { result: { partial: string } };
  result: { result: RecognitionResult };
};
export type ModelEvents = { load: { result: boolean }; error: Failure };

export type Recognizer = {
  setWords(enabled: boolean): void;
  acceptWaveformFloat(samples: Float32Array, sampleRate: number): void;
  retrieveFinalResult(): void;
  on<K extends keyof RecognizerEvents>(
    event: K,
    callback: (message: RecognizerEvents[K]) => void
  ): void;
};

type Model = {
  // In 0.0.8 Model.terminate() queues a request that assumes a loaded model.
  // Own the underlying worker directly so cancellation also interrupts a download.
  worker: Pick<Worker, 'terminate' | 'addEventListener'>;
  KaldiRecognizer: new (sampleRate: number, grammar?: string) => Recognizer;
  on<K extends keyof ModelEvents>(event: K, callback: (message: ModelEvents[K]) => void): void;
};

export const loadSdk = async (signal: AbortSignal) => {
  signal.throwIfAborted();
  const sdk: Promise<{ Model: new (url: string) => Model }> = import(/* @vite-ignore */ sdkUrl);
  const { Model } = await Promise.race([sdk, getAbortSignalPromise(signal)]);
  signal.throwIfAborted();
  return new Model(modelUrl);
};
