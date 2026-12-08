import type { KatakitEvent } from '@katakit/core';
import type { WordRushJudgment } from '../wordRushModel';
import type { Challenge } from '../challenges';

export type WordRushNote = Readonly<{ id: string; text: string; evidence: string }>;
export type RoundStartedEvent = KatakitEvent<{
  type: 'roundStarted';
  roundId: string;
  challenge: Challenge;
  seconds: number | null;
  deadline: number | null;
}>;
export type JudgmentsAcceptedEvent = KatakitEvent<{
  type: 'judgmentsAccepted';
  notes: readonly WordRushNote[];
  judgments: readonly WordRushJudgment[];
  cursor: number;
}>;
export type AnswerRemovedEvent = KatakitEvent<{ type: 'answerRemoved'; id: string }>;
export type RoundEndingStartedEvent = KatakitEvent<{ type: 'roundEndingStarted'; at: number }>;
export type RoundInputSealedEvent = KatakitEvent<{ type: 'roundInputSealed' }>;
export type WordRushEvent =
  | RoundStartedEvent
  | JudgmentsAcceptedEvent
  | AnswerRemovedEvent
  | RoundEndingStartedEvent
  | RoundInputSealedEvent;
