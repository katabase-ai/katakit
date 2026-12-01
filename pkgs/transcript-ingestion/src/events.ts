import type { KatakitEvent } from '@katakit/core';
import type { AudioSource, Word, Utterance, Turn } from './types';
export type {
  AudioSource,
  AudioSegment,
  Word,
  Utterance,
  UtteranceContent,
  Turn,
  TurnContent,
} from './types';

/** Records the source's wall-clock mapping once, before units reference it. */
export type AudioSourceAddedEvent = KatakitEvent<{
  type: 'audioSourceAdded';
  audioSource: AudioSource;
}>;

/** Introduces a provisional word. */
export type WordAddedEvent = KatakitEvent<{ type: 'wordAdded'; word: Word }>;
/** Replaces a word's full snapshot, preserving final status if already finalized. */
export type WordUpdatedEvent = KatakitEvent<{ type: 'wordUpdated'; word: Word }>;
/** Supplies a final word; a preceding Added event is optional. */
export type WordFinalizedEvent = KatakitEvent<{ type: 'wordFinalized'; word: Word }>;

/** Introduces a provisional utterance. */
export type UtteranceAddedEvent = KatakitEvent<{ type: 'utteranceAdded'; utterance: Utterance }>;
/** Replaces an utterance's full snapshot, preserving final status if already finalized. */
export type UtteranceUpdatedEvent = KatakitEvent<{
  type: 'utteranceUpdated';
  utterance: Utterance;
}>;
/** Supplies a final utterance; does not finalize a containing turn. */
export type UtteranceFinalizedEvent = KatakitEvent<{
  type: 'utteranceFinalized';
  utterance: Utterance;
}>;

/** Introduces a provisional turn. */
export type TurnAddedEvent = KatakitEvent<{ type: 'turnAdded'; turn: Turn }>;
/** Replaces a turn's full snapshot, preserving final status if already finalized. */
export type TurnUpdatedEvent = KatakitEvent<{ type: 'turnUpdated'; turn: Turn }>;
/** Supplies a final turn, whether reported by an adapter or an explicitly attached policy. */
export type TurnFinalizedEvent = KatakitEvent<{ type: 'turnFinalized'; turn: Turn }>;

/** The nine unit lifecycle events plus the source metadata needed to interpret audio time. */
export type TranscriptIngestionEvent =
  | AudioSourceAddedEvent
  | WordAddedEvent
  | WordUpdatedEvent
  | WordFinalizedEvent
  | UtteranceAddedEvent
  | UtteranceUpdatedEvent
  | UtteranceFinalizedEvent
  | TurnAddedEvent
  | TurnUpdatedEvent
  | TurnFinalizedEvent;

/** Input to ingestion. Core assigns event sequence and recording time after acceptance. */
export type TranscriptIngestionInput = TranscriptIngestionEvent extends infer Event
  ? Event extends KatakitEvent
    ? Omit<Event, 'meta'>
    : never
  : never;
