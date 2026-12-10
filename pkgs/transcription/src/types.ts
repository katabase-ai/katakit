import type { TranscriptionError } from './errors';

/** Recognition segment. Times are milliseconds relative to a session; drafts may be revised. */
export type TranscriptionSegment = {
  id: string;
  sourceId: string;
  text: string;
  startMs?: number;
  endMs?: number;
};

export type TranscriptionState = {
  phase: 'idle' | 'loading' | 'ready' | 'starting' | 'running' | 'stopping' | 'error' | 'disposed';
  progress?: number;
  error?: TranscriptionError;
};

/** The same result callbacks work for streaming and chunked recognizers. */
export type TranscriptionCallbacks = {
  onState?: (state: TranscriptionState) => void;
  /** Replacement draft text, with source/segment identity and audio times when the engine supplies them. */
  onProvisional?: (text: string, segment?: TranscriptionSegment) => void;
  onFinal: (segment: TranscriptionSegment) => void;
  /** All pending final results have been delivered; safe to flush a transcript turn. */
  onStop?: () => void;
};

export type Transcriber = {
  load: () => Promise<void>;
  /** Begin a session. Omit sourceId to generate a distinct ID for every session. */
  start: (options?: { sourceId?: string }) => Promise<void>;
  /** Mono float PCM in [-1, 1]. The caller retains ownership of the buffer. */
  write: (audio: Float32Array, sampleRate: number) => void;
  /** Drain pending recognition; keep the loaded model for another session. */
  stop: () => Promise<void>;
  /** Stop and release the model/worker. Idempotent, including during loading. */
  dispose: () => Promise<void>;
};

export type EngineEvents = {
  onProgress: (progress?: number) => void;
  /** Emit a replacement hypothesis; optional metadata uses the same audio clock as final segments. */
  onProvisional: (text: string, segment?: TranscriptionSegment) => void;
  onFinal: (segment: TranscriptionSegment) => void;
  onError: (error: unknown) => void;
};

export type EngineSession = {
  start: (sourceId: string) => void | Promise<void>;
  write: (audio: Float32Array, sampleRate: number) => void;
  stop: () => void | Promise<void>;
  close: () => void | Promise<void>;
};

/** An engine loads one recognizer and returns a reusable session owner. */
export type TranscriptionEngine = (events: EngineEvents) => Promise<EngineSession>;
