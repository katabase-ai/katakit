import type { ModelArch, Transcriber } from '@moonshine-ai/moonshine-wasm';
type Moonshine = typeof import('@moonshine-ai/moonshine-wasm');

declare const self: DedicatedWorkerGlobalScope;

//#region Communication

export type ReqMessage =
  | {
      type: 'load';
      arch: ModelArch;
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

self.onmessage = async (event: MessageEvent<ReqMessage>) => {
  if (event.data.type === 'load') {
    await loadTranscriber(event.data.arch, (loaded, total) => {
      self.postMessage({ type: 'progress', loaded, total });
    });
  } else if (event.data.type === 'addAudioChunk') {
    await addAudioChunk(event.data.chunk, event.data.sampleRate);
  } else if (event.data.type === 'stop') {
    await stop();
  }
};

//#endregion

/**
 * This imports the sdk from CDN because it has relative imports.
 * TODO: maybe repackage this.
 */
const sdkUrl = 'https://cdn.jsdelivr.net/npm/@moonshine-ai/moonshine-wasm@0.1.6/dist/index.js';

let sdk = import(sdkUrl) as Promise<Moonshine>;

let transcriber: Transcriber | Promise<Transcriber> | undefined;

const loadTranscriber = async (
  arch: ModelArch,
  onProgress: (loaded: number, total: number) => void
) => {
  const { Transcriber } = await sdk;

  if (transcriber) {
    throw new Error('Transcriber already loading');
  }

  transcriber = Transcriber.load({
    language: 'en',
    modelArch: arch,
    onProgress: (loaded, total) => {
      if (total) {
        onProgress(loaded, total);
      }
    },
  });

  const awaitedTranscriber = await transcriber;

  awaitedTranscriber.addListener({
    onLineStarted: ({ line }) =>
      self.postMessage({ type: 'provisionalSegment', text: line.text } satisfies ResMessage),
    onLineTextChanged: ({ line }) =>
      self.postMessage({ type: 'provisionalSegment', text: line.text } satisfies ResMessage),
    onLineCompleted: ({ line }) =>
      self.postMessage({
        type: 'segment',
        text: line.text,
        startMs: line.startTime * 1000,
        endMs: (line.startTime + line.duration) * 1000,
      } satisfies ResMessage),
    onError: ({ error }) => self.postMessage({ type: 'error', error } satisfies ResMessage),
  });

  awaitedTranscriber.start();

  return awaitedTranscriber;
};

const getTranscriber = async () => {
  if (!transcriber) {
    throw new Error('Transcriber not loaded');
  }
  return await transcriber;
};

const addAudioChunk = async (chunk: Float32Array, sampleRate: number) => {
  const transcriber = await getTranscriber();

  transcriber.addAudio(chunk, sampleRate);
};

const stop = async () => {
  const transcriber = await getTranscriber();
  transcriber.stop();
};
