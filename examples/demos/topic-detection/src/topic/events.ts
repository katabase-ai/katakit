import type { KatakitEvent } from '@katakit/core';
import type { TranscriptIngestionEvent } from '@katakit/transcript-ingestion';

/** A validated assessment, including unknown/unchanged results, covers this many completed turns. */
export type TopicAssessedEvent = KatakitEvent<{
  type: 'topicAssessed';
  topic: string | null;
  cursor: number;
}>;

/** Confirmation references the exact title the user saw, rather than a later model response. */
export type TopicConfirmedEvent = KatakitEvent<{
  type: 'topicConfirmed';
  titleSequence: number;
}>;

export type TopicEditedAndConfirmedEvent = KatakitEvent<{
  type: 'topicEditedAndConfirmed';
  topic: string;
  basedOn: number | null;
}>;

export type TopicUpdatesResumedEvent = KatakitEvent<{ type: 'topicUpdatesResumed' }>;
export type TopicEvent =
  | TopicAssessedEvent
  | TopicConfirmedEvent
  | TopicEditedAndConfirmedEvent
  | TopicUpdatesResumedEvent;
export type TopicDemoEvent = TopicEvent | TranscriptIngestionEvent;

export const isTopicEvent = (event: KatakitEvent): event is TopicEvent =>
  ['topicAssessed', 'topicConfirmed', 'topicEditedAndConfirmed', 'topicUpdatesResumed'].includes(
    event.type
  );
