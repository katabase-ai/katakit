import { property } from '@katakit/core';
import { createTranscriptSession as createSession } from '@katakit/transcript-ingestion';
import { map } from 'rxjs';

/** One microphone input with explicitly selected utterance and turn policies. */
export const createTranscriptSession = () => {
  const session = createSession({ assembly: { wordGapMs: 500, turnDeliveryGapMs: 1400 } });
  return {
    ...session,
    turns$: property(
      session.views.turns$.pipe(map(turns => turns.filter(turn => turn.status === 'final')))
    ),
    pending$: property(
      session.views.turns$.pipe(
        map(turns => turns.find(turn => turn.status === 'provisional') ?? null)
      )
    ),
    provisional$: property(
      session.views.utterances$.pipe(
        map(units => ({
          text: units
            .filter(unit => unit.status === 'provisional')
            .map(unit => unit.text)
            .join(' '),
        }))
      )
    ),
  };
};
