import { Emitter, EventType } from 'mitt';

export type TranscriptionAdapter<T extends Record<EventType, unknown>> = {
  start: () => void;
  addAudioChunk: (chunk: Float32Array, sampleRate: number) => void;
  stop: () => void;
  emitter: Emitter<T>;
};
