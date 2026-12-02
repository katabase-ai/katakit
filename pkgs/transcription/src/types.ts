import type { TranscriptionError } from './errors';

/**
 * A finalized model-emitted utterance. Its length and boundaries are model-dependent:
 * it may be a word, a line, or text from an audio-processing block. Times, when
 * provided, are milliseconds relative to the audio session; a block's times do
 * not imply word alignment, speaker identity, or a conversation-turn boundary.
 */
export type TranscriptionSegment = {
  id: string;
  sourceId: string;
  text: string;
  startMs?: number;
  endMs?: number;
};

/** A model- or adapter-detected end of a conversation turn, not a processing-block edge. */
export type TranscriptionTurn = {
  /** The audio source in which the turn was detected, not a speaker identity. */
  sourceId: string;
  /** Audio-relative end time when known; never inferred from callback delivery time. */
  endMs?: number;
};

export type TranscriptionState = {
  phase: 'idle' | 'loading' | 'ready' | 'starting' | 'running' | 'stopping' | 'error' | 'disposed';
  progress?: number;
  error?: TranscriptionError;
};

/** Callbacks shared by streaming and chunked recognizers. At least onFinal is required for compatibility. */
export type TranscriptionCallbacks = {
  onState?: (state: TranscriptionState) => void;
  onProvisional?: (text: string) => void;
  /** Finalized model output. Receives the same payload as the legacy onFinal callback. */
  onUtterance?: (utterance: TranscriptionSegment) => void;
  /** Required legacy callback; called after onUtterance with the same result when both are supplied. */
  onFinal: (segment: TranscriptionSegment) => void;
  /** Only emitted when a provider or adapter has evidence that a turn ended; shipped adapters do not emit turns. */
  onTurn?: (turn: TranscriptionTurn) => void;
  /** Pending final and turn callbacks have been delivered; does not itself indicate a turn end. */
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

/** Engine output: emit a turn only on provider or adapter evidence, never on stop alone. */
export type EngineEvents = {
  onProgress: (progress?: number) => void;
  onProvisional: (text: string) => void;
  onFinal: (segment: TranscriptionSegment) => void;
  /** An actual turn boundary, when the engine has evidence for one. */
  onTurn: (turn: TranscriptionTurn) => void;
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
