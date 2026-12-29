import { Emitter, EventType } from 'mitt';

/** Bytes loaded and expected for a provider-reported download. */
export type LoadingEventData = {
  loaded: number;
  total: number;
};

export type LoadingEvent = {
  loading: LoadingEventData;
};

export type ProvisionalSegmentEventData = {
  text: string;
};

export type ProvisionalSegmentEvent = {
  provisionalSegment: ProvisionalSegmentEventData;
};

export type SegmentEventData = {
  text: string;
  startMs: number;
  endMs: number;
};

export type SegmentEvent = {
  segment: SegmentEventData;
};

export type TurnEndEvent = {
  /** The preceding finalized segments form a complete turn. */
  turnEnd: void;
};

export type GenericErrorEventData = {
  error: Error;
};

export type GenericErrorEvent = {
  error: GenericErrorEventData;
};

/** Shared loading event, extensible with provider-specific transcript events. */
export type TranscriberEvents = LoadingEvent & Record<EventType, unknown>;

export type StartedTranscriberAdapter = {
  addAudioChunk: (chunk: Float32Array, sampleRate: number) => void | Promise<void>;
  /** After the last write, deliver remaining segments and end the current turn.
   * Await before writing a new recording. The loaded model lives until abort.
   * Optional for third-party adapters without graceful finalization. */
  finish?: () => Promise<void>;
};

/** Recognizer that consumes mono PCM frames at the supplied sample rate. */
export type TranscriberAdapter<T extends TranscriberEvents> = {
  key: string;
  create: () => {
    emitter: Emitter<T>;
    start: (abortSignal: AbortSignal) => Promise<StartedTranscriberAdapter>;
  };
};
