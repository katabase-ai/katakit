import type { KatakitEvent } from '@katakit/core';
import type { WordRushJudgment } from './wordRushModel';

export type WordRushNote = { id: string; text: string; evidence: string };

export type WordRushFact =
  | {
      type: 'roundStarted';
      roundId: string;
      challengeId: string;
      seconds: number | null;
      deadline: number | null;
    }
  | { type: 'speechSegmentRecorded'; id: string; text: string }
  | {
      type: 'judgmentsAccepted';
      notes: WordRushNote[];
      judgments: WordRushJudgment[];
      cursor: number;
    }
  | { type: 'answerRemoved'; id: string }
  | { type: 'roundEndingStarted'; at: number }
  | { type: 'roundInputSealed' };

export type WordRushEvent = KatakitEvent<WordRushFact>;
