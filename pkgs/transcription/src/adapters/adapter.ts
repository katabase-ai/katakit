import { Emitter, EventType } from 'mitt';

/** Bytes loaded and expected for a provider-reported download. */
export type LoadingEventData = {
  loaded: number;
  total: number;
};

/** Shared loading event, extensible with provider-specific transcript events. */
export type TranscriptionEvents = { loading: LoadingEventData } & Record<EventType, unknown>;

/** Recognizer that consumes mono PCM frames at the supplied sample rate. */
export type TranscriptionAdapter<T extends TranscriptionEvents> = {
  key: string;
  start: () => void | Promise<void>;
  addAudioChunk: (chunk: Float32Array, sampleRate: number) => void;
  stop: () => void | Promise<void>;
  emitter: Emitter<T>;
};
