import { Emitter, EventType } from 'mitt';

export type LoadingEventData = {
  loaded: number;
  total: number;
};

export type TranscriptionEvents = { loading: LoadingEventData } & Record<EventType, unknown>;

export type TranscriptionAdapter<T extends TranscriptionEvents> = {
  key: string;
  start: () => void | Promise<void>;
  addAudioChunk: (chunk: Float32Array, sampleRate: number) => void;
  stop: () => void;
  emitter: Emitter<T>;
};
