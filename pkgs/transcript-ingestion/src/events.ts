import type { KatakitEvent } from '@katakit/core';

/** Finalized source-neutral input, with the producer's ID, speaker and audio times. */
export type TranscriptionSegment = {
  id: string;
  text: string;
  speaker: string;
  startMs: number;
  endMs: number;
};

export type TranscriptionSegmentAddedEvent = KatakitEvent<
  {
    type: 'transcriptionSegmentAdded';
  } & TranscriptionSegment
>;

export type PendingConversationTurn = {
  text: string;
  startMs: number;
  endMs: number;
};

export type ConversationTurn = {
  id: string;
  text: string;
  startMs: number;
  endMs: number;
};

export type ConversationTurnAddedEvent = KatakitEvent<
  {
    type: 'conversationTurnAdded';
  } & ConversationTurn
>;

export type ProvisionalTranscriptionSegment = {
  text: string;
  speaker: string;
  /** Optional recognizer segment identity; a matching final for this speaker clears the draft. */
  id?: string;
  /** Optional recognizer-provided audio endpoints in milliseconds, not delivery times. */
  startMs?: number;
  endMs?: number;
};

export type ProvisionalTranscriptionSegmentAddedEvent = KatakitEvent<
  {
    type: 'provisionalTranscriptionSegmentAdded';
  } & ProvisionalTranscriptionSegment
>;

export type TranscriptIngestionEvent =
  | TranscriptionSegmentAddedEvent
  | ConversationTurnAddedEvent
  | ProvisionalTranscriptionSegmentAddedEvent;
