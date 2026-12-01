import { property } from '@katakit/core';
import {
  createTranscriptSession as createSession,
  type AudioSource,
  type Utterance,
} from '@katakit/transcript-ingestion';
import { map } from 'rxjs';

/** Chrome messages/storage serialize Dates; retain the origin with every stored utterance. */
export type CapturedUtterance = {
  source: Omit<AudioSource, 'startedAt'> & { startedAt: string };
  utterance: Utterance;
};

export const createTranscriptSession = () => {
  const session = createSession({ assembly: { wordGapMs: 500, turnDeliveryGapMs: 1400 } });
  return {
    turns$: property(
      session.views.turns$.pipe(map(turns => turns.filter(turn => turn.status === 'final')))
    ),
    pending$: property(
      session.views.turns$.pipe(
        map(turns => turns.find(turn => turn.status === 'provisional') ?? null)
      )
    ),
    acceptUtterance: ({ source, utterance }: CapturedUtterance) => {
      session.callbacks.onAudioSource({ ...source, startedAt: new Date(source.startedAt) });
      session.callbacks.onUtteranceFinalized(utterance);
    },
    onStop: session.flush,
    close: session.close,
  };
};
