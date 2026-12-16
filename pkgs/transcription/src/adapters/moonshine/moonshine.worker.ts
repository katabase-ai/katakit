import type { ModelArch, Transcriber } from '@moonshine-ai/moonshine-wasm';
import { expose } from 'comlink';
import { type MoonshineWorkerMessage } from './moonshine';

type Moonshine = typeof import('@moonshine-ai/moonshine-wasm');

declare const self: DedicatedWorkerGlobalScope;

/**
 * This imports the sdk from CDN because it has relative imports.
 * TODO: maybe repackage this.
 */
const sdkUrl = 'https://cdn.jsdelivr.net/npm/@moonshine-ai/moonshine-wasm@0.1.6/dist/index.js';

let sdk = import(sdkUrl) as Promise<Moonshine>;

let transcriber: Transcriber | Promise<Transcriber> | undefined;

const loadTranscriber = async (arch: ModelArch) => {
  const { Transcriber } = await sdk;

  if (transcriber) {
    throw new Error('Transcriber already loading');
  }

  transcriber = Transcriber.load({
    language: 'en',
    modelArch: arch,
    onProgress: (loaded, total) => {
      if (total) {
        self.postMessage({
          workerMessage: true,
          type: 'loading',
          loaded,
          total,
        } satisfies MoonshineWorkerMessage);
      }
    },
  });

  const awaitedTranscriber = await transcriber;
  transcriber = awaitedTranscriber;

  awaitedTranscriber.addListener({
    onLineStarted: ({ line }) =>
      self.postMessage({
        workerMessage: true,
        type: 'provisionalSegment',
        text: line.text,
      } satisfies MoonshineWorkerMessage),
    onLineTextChanged: ({ line }) =>
      self.postMessage({
        workerMessage: true,
        type: 'provisionalSegment',
        text: line.text,
      } satisfies MoonshineWorkerMessage),
    onLineCompleted: ({ line }) =>
      self.postMessage({
        workerMessage: true,
        type: 'segment',
        text: line.text,
        startMs: line.startTime * 1000,
        endMs: (line.startTime + line.duration) * 1000,
      } satisfies MoonshineWorkerMessage),
    onError: ({ error }) =>
      self.postMessage({
        workerMessage: true,
        type: 'error',
        error,
      } satisfies MoonshineWorkerMessage),
  });

  awaitedTranscriber.start();
};

const addAudioChunk = (chunk: Float32Array, sampleRate: number) => {
  if (!transcriber || transcriber instanceof Promise) {
    throw new Error('Transcriber not loaded');
  }

  transcriber.addAudio(chunk, sampleRate);
};

const stop = async () => {
  const awaitedTranscriber = await transcriber;
  if (!awaitedTranscriber) {
    throw new Error('Transcriber not loaded');
  }
  try {
    awaitedTranscriber.stop();
  } finally {
    awaitedTranscriber.close();
  }
};

const api = {
  loadTranscriber,
  addAudioChunk,
  stop,
};
export type MoonshineWorkerApi = typeof api;

expose(api);
