import { skipReplay } from '@katakit/core';
import { createTranscriptSession } from '@katakit/transcript-ingestion';
import { distinctUntilChanged, filter, map } from 'rxjs';

/** One speaker per input; grouping is an explicit application choice. */
export const createTranscriptInput = () => {
  const session = createTranscriptSession({
    assembly: { wordGapMs: 500, turnDeliveryGapMs: 1400 },
  });
  const { views } = session;
  const display = (turn: ReturnType<typeof views.turns$.get>[number]) => ({
    id: turn.id,
    text: turn.text,
    sourceId: turn.audio?.audioSourceId,
    speaker: turn.speakerId,
    startMs: turn.audio?.startMs,
    endMs: turn.audio?.endMs,
  });
  return {
    ...session,
    // Snapshot each finalized contribution for the notes history and inference cursor.
    turns$: views.events$.pipe(
      skipReplay(),
      filter(event => event.type === 'turnFinalized'),
      map(event => display(views.turns$.get().find(turn => turn.id === event.turn.id)!))
    ),
    currentTurn$: views.turns$.pipe(
      map(turns => {
        const turn = turns.find(turn => turn.status === 'provisional');
        return turn ? display(turn) : undefined;
      })
    ),
    provisional$: views.utterances$.pipe(
      map(
        units =>
          units
            .filter(unit => unit.status === 'provisional')
            .map(unit => unit.text)
            .join(' ') || undefined
      ),
      distinctUntilChanged()
    ),
  };
};
