import type { EngineSession, EngineEvents, TranscriptionEngine } from '../../lifecycle/types';

type MoonshineLine = { id: string; text: string; startTime: number; duration: number };
type MoonshineStream = {
  start: () => void;
  stop: () => void;
  close: () => void;
  addAudio: (audio: Float32Array, sampleRate: number) => void;
  transcribe: () => unknown;
  addListener: (listener: {
    onLineStarted: (event: { line: MoonshineLine }) => void;
    onLineTextChanged: (event: { line: MoonshineLine }) => void;
    onLineCompleted: (event: { line: MoonshineLine }) => void;
    onError: (event: { error: Error }) => void;
  }) => void;
};

// Keep the public contract structural so Whisper users need no Moonshine SDK types.
type MoonshineSdk = {
  Transcriber: {
    load: (options: {
      language: string;
      modelArch: 2 | 4 | 5;
      onProgress: (loaded: number, total: number | undefined) => void;
    }) => Promise<{ createStream: () => MoonshineStream; close: () => void }>;
  };
};

export type MoonshineOptions = {
  model?: 'tiny' | 'small' | 'medium';
  /** Load the SDK with its ESM, WASM and pthread files preserved as siblings. */
  loadSdk: () => Promise<MoonshineSdk>;
};

const loadMoonshine = async (
  options: MoonshineOptions,
  events: EngineEvents
): Promise<EngineSession> => {
  const sdk = await options.loadSdk();
  const model = await sdk.Transcriber.load({
    language: 'en',
    modelArch: { tiny: 2, small: 4, medium: 5 }[options.model ?? 'small'] as 2 | 4 | 5,
    onProgress: (bytes, total) => events.onProgress(total ? bytes / total : undefined),
  });
  let stream: MoonshineStream | undefined;
  return {
    start: sourceId => {
      const completed = new Map<string, string>();
      stream = model.createStream();
      const added = new Set<string>();
      const utterance = (line: MoonshineLine) => ({
        id: JSON.stringify([sourceId, 'moonshine', line.id]),
        content: { kind: 'text' as const, text: line.text },
        audio: {
          audioSourceId: sourceId,
          startMs: line.startTime * 1000,
          endMs: (line.startTime + line.duration) * 1000,
        },
      });
      const provisional = (line: MoonshineLine) => {
        if (completed.has(line.id)) {
          const snapshot = utterance(line);
          const key = JSON.stringify(snapshot);
          if (completed.get(line.id) !== key) {
            completed.set(line.id, key);
            events.onUtteranceUpdated?.(snapshot);
          }
          return;
        }
        if (added.has(line.id)) events.onUtteranceUpdated?.(utterance(line));
        else {
          added.add(line.id);
          events.onUtteranceAdded?.(utterance(line));
        }
      };
      stream.addListener({
        onLineStarted: ({ line }) => provisional(line),
        onLineTextChanged: ({ line }) => provisional(line),
        onLineCompleted: ({ line }) => {
          const snapshot = utterance(line);
          const key = JSON.stringify(snapshot);
          if (completed.get(line.id) === key) return;
          completed.set(line.id, key);
          events.onUtteranceFinalized?.(snapshot);
        },
        onError: ({ error }) => events.onError(error),
      });
      stream.start();
    },
    write: (audio, sampleRate) => {
      stream!.addAudio(audio, sampleRate);
      stream!.transcribe();
    },
    stop: () => {
      try {
        stream?.stop();
      } finally {
        stream?.close();
        stream = undefined;
      }
    },
    close: () => {
      try {
        stream?.close();
      } finally {
        stream = undefined;
        model.close();
      }
    },
  };
};

export const moonshine =
  (options: MoonshineOptions): TranscriptionEngine =>
  events =>
    loadMoonshine(options, events);
