import type { KatakitEvent } from '@katakit/core';
import type { WordRushJudgment } from './wordRushModel';

export type WordRushNote = { id: string; text: string; evidence: string };

export type RoundStartedEvent = KatakitEvent<{
  type: 'roundStarted';
  roundId: string;
  challengeId: string;
  seconds: number | null;
  deadline: number | null;
}>;
export type SpeechSegmentRecordedEvent = KatakitEvent<{
  type: 'speechSegmentRecorded';
  id: string;
  text: string;
}>;
export type JudgmentsAcceptedEvent = KatakitEvent<{
  type: 'judgmentsAccepted';
  notes: WordRushNote[];
  judgments: WordRushJudgment[];
  cursor: number;
}>;
export type AnswerRemovedEvent = KatakitEvent<{ type: 'answerRemoved'; id: string }>;
export type RoundEndingStartedEvent = KatakitEvent<{ type: 'roundEndingStarted'; at: number }>;
export type RoundInputSealedEvent = KatakitEvent<{ type: 'roundInputSealed' }>;
export type WordRushEvent =
  | RoundStartedEvent
  | SpeechSegmentRecordedEvent
  | JudgmentsAcceptedEvent
  | AnswerRemovedEvent
  | RoundEndingStartedEvent
  | RoundInputSealedEvent;
