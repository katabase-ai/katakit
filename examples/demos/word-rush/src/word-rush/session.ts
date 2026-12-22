import { property } from '@katakit/core';
import { BehaviorSubject, type Subscription } from 'rxjs';
import type { WordRushConnection, WordRushRequestError } from '../wordRushModel';
import { createWordRushRound, type WordRushRound } from './round';
import type { RoundSettings } from './plugin';
import { challengeCategories } from '../challenges';

/** Application owner for one visit. Holds resources and settings, never a copy of game content. */
export const createWordRushSession = () => {
  const round = new BehaviorSubject<WordRushRound | null>(null);
  const settings = new BehaviorSubject<RoundSettings>({ category: '', seconds: 60 });
  const service = new BehaviorSubject<{ connected: boolean; failure?: WordRushRequestError }>({
    connected: false,
  });
  let connection: WordRushConnection | undefined;
  let previousChallengeId: string | undefined;
  let failures: Subscription | undefined;
  let closed = false;
  const releaseRound = () => {
    const current = round.value;
    previousChallengeId = current?.content$.get()?.challenge.id ?? previousChallengeId;
    failures?.unsubscribe();
    current?.stop();
    round.next(null);
  };
  return {
    round$: property(round.asObservable()),
    settings$: property(settings.asObservable()),
    service$: property(service.asObservable()),
    configure: (next: RoundSettings) => {
      const content = round.value?.content$.get();
      if (closed || (content && content.phase !== 'finished')) return;
      if (
        (next.category && !challengeCategories.some(category => category.id === next.category)) ||
        (next.seconds !== null && (!Number.isFinite(next.seconds) || next.seconds <= 0))
      )
        return;
      releaseRound();
      settings.next(next);
    },
    connect: (next: WordRushConnection) => {
      if (closed) return;
      connection = next;
      service.next({ connected: true });
    },
    begin: () => {
      const current = round.value;
      if (
        closed ||
        !connection ||
        service.value.failure?.policy.terminal ||
        (current && (current.content$.get()?.phase !== 'finished' || current.judge$.get().busy))
      )
        return false;
      releaseRound();
      const next = createWordRushRound();
      next.game.begin(settings.value, connection, previousChallengeId);
      failures = next.judge$.subscribe(({ failure }) => {
        // Allowance belongs to the admitted visit, not the round being discarded.
        if (
          failure &&
          (failure.policy.restart ||
            (failure.policy.terminal && failure.policy.code !== 'context_limit'))
        )
          service.next({ connected: true, failure });
      });
      round.next(next);
      return true;
    },
    disconnect: () => {
      if (closed) return;
      connection = undefined;
      round.value?.game.disconnect();
      service.next({ connected: false });
    },
    // Browser/gallery adaptation stays outside input and application plugins.
    ingestSegment: (segment: {
      sourceId: string;
      id: string;
      text: string;
      startMs?: number;
      endMs?: number;
    }) =>
      round.value?.ingestTranscriptionSegment({
        id: `${segment.sourceId}:${segment.id}`,
        text: segment.text,
        speaker: 'microphone',
        // Ingestion requires numbers; -1 denotes unavailable audio timing.
        startMs: segment.startMs ?? -1,
        endMs: segment.endMs ?? -1,
      }),
    completeTurn: () => round.value?.completeTurn(),
    updateProvisional: (text: string) =>
      round.value?.game.updateProvisional({ text, speaker: 'microphone' }),
    flush: () => round.value?.game.sealInput(),
    close: () => {
      if (closed) return;
      closed = true;
      connection = undefined;
      releaseRound();
      round.complete();
      settings.complete();
      service.complete();
    },
  };
};
export type WordRushSession = ReturnType<typeof createWordRushSession>;
