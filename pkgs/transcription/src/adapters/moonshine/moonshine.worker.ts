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
let stream: ReturnType<Transcriber['createStream']> | undefined;

const load = async (arch: ModelArch) => {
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

  transcriber = await transcriber;
};

const startStream = (model: Transcriber) => {
  const recording = model.createStream();
  recording.addListener({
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

  recording.start();
  return recording;
};

// Use the worker's own message channel for all RPC replies. This orders the
// finish acknowledgement after any final lines posted synchronously by stop().
const api = {
  load,
  addAudioChunk(chunk: Float32Array, sampleRate: number) {
    if (!transcriber || transcriber instanceof Promise) throw new Error('Transcriber not loaded');
    stream ??= startStream(transcriber);
    stream.addAudio(chunk, sampleRate);
    stream.transcribe();
  },
  finish() {
    const recording = stream;
    stream = undefined;
    try {
      recording?.stop();
    } finally {
      recording?.close();
    }
  },
};
export type MoonshineWorkerApi = typeof api;

expose(api);
