import type { TranscriptionError } from './errors';
import type { AudioSource, Word, Utterance, Turn } from '@katakit/transcript-ingestion/types';

/** Framework-independent evidence callbacks. No event log or plugin runtime is required. */
export type TranscriptCallbacks = {
  onAudioSource?: (source: AudioSource) => void;
  onWordAdded?: (word: Word) => void;
  onWordUpdated?: (word: Word) => void;
  onWordFinalized?: (word: Word) => void;
  onUtteranceAdded?: (utterance: Utterance) => void;
  onUtteranceUpdated?: (utterance: Utterance) => void;
  onUtteranceFinalized?: (utterance: Utterance) => void;
  onTurnAdded?: (turn: Turn) => void;
  onTurnUpdated?: (turn: Turn) => void;
  onTurnFinalized?: (turn: Turn) => void;
};

export type TranscriptionState = {
  phase: 'idle' | 'loading' | 'ready' | 'starting' | 'running' | 'stopping' | 'error' | 'disposed';
  progress?: number;
  error?: TranscriptionError;
};

/** The same result callbacks work for streaming and chunked recognizers. */
export type TranscriptionCallbacks = TranscriptCallbacks & {
  onState?: (state: TranscriptionState) => void;
  /** All pending final results have been delivered; safe to flush a transcript turn. */
  onStop?: () => void;
};

export type Transcriber = {
  load: () => Promise<void>;
  /**
   * Begin a timeline. Supply audioSource for prerecorded PCM or a known origin.
   * Without it, PCM uses start time as an approximate live origin; microphone capture
   * estimates offset zero from its first buffer. Omit sourceId for a fresh ID.
   */
  start: (options?: { sourceId?: string; audioSource?: AudioSource }) => Promise<void>;
  /** Mono float PCM in [-1, 1]. The caller retains ownership of the buffer. */
  write: (audio: Float32Array, sampleRate: number) => void;
  /** Drain pending recognition; keep the loaded model for another session. */
  stop: () => Promise<void>;
  /** Stop and release the model/worker. Idempotent, including during loading. */
  dispose: () => Promise<void>;
};

export type EngineEvents = Omit<TranscriptCallbacks, 'onAudioSource'> & {
  onProgress: (progress?: number) => void;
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
