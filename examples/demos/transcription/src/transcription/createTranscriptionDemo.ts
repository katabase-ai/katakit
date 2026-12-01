import { createTranscriptInput } from './transcriptInput';
import { property } from '@katakit/core';
import type { TranscriptIngestionEvent } from '@katakit/transcript-ingestion';
import { bind } from '@react-rxjs/core';
import { combineLatest, map, shareReplay, Subject, takeUntil } from 'rxjs';

/**
 * Create one transcript session for the standalone page or a gallery visit.
 * The input adapter owns ingestion's event log and turn timer. This factory combines its
 * completed, pending, and provisional projections into state$ and binds that view for React.
 * Callers feed recognition callbacks through the returned methods and stop/drain capture
 * before flushing and closing the session. Restoring typed history starts neither capture
 * nor a turn timer.
 */
export const createTranscriptionDemo = ({
  initialEvents = [],
}: { initialEvents?: readonly TranscriptIngestionEvent[] } = {}) => {
  const input = createTranscriptInput(initialEvents);
  const { turns$, utterances$ } = input.views;
  const closed = new Subject<void>();
  const state$ = property(
    combineLatest([turns$, utterances$]).pipe(
      map(([turns, utterances]) => {
        const display = (turn: (typeof turns)[number]) => ({
          ...turn,
          startMs: turn.audio?.startMs,
          endMs: turn.audio?.endMs,
        });
        return {
          completedTurns: turns.filter(turn => turn.status === 'final').map(display),
          currentTurn: turns.filter(turn => turn.status === 'provisional').map(display)[0],
          provisional:
            utterances
              .filter(unit => unit.status === 'provisional')
              .map(unit => unit.text)
              .join(' ') || undefined,
        };
      }),
      takeUntil(closed),
      shareReplay({ bufferSize: 1, refCount: true })
    )
  );
  // Bind once, outside rendering. Subscribe boundaries own only their UI subscriptions.
  const [useTranscript, transcript$] = bind(state$);
  return {
    callbacks: input.callbacks,
    flush: input.flush,
    state$,
    events$: input.events$,
    useTranscript,
    transcript$,
    close: () => {
      input.close();
      closed.next();
      closed.complete();
    },
  };
};
