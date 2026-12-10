import { createTranscriptInput } from './transcriptInput';
import { property } from '@katakit/core';
import type { TranscriptIngestionEvent } from '@katakit/transcript-ingestion';
import {
  combineLatest,
  distinctUntilChanged,
  map,
  scan,
  shareReplay,
  startWith,
  Subject,
  takeUntil,
} from 'rxjs';
import { projectTranscriptTimeline, type TranscriptRecording } from './projectTranscriptTimeline';

/**
 * Create one transcript session for the standalone page or a gallery visit.
 * The input adapter owns ingestion's event log and turn timer. This factory combines its
 * completed, pending, and provisional projections into state$.
 * Callers feed recognition callbacks through the returned methods and stop/drain capture
 * before closing the session, which stops Katakit. Restoring typed history starts neither capture
 * nor a turn timer.
 */
export const createTranscriptionDemo = ({
  initialEvents = [],
}: { initialEvents?: readonly TranscriptIngestionEvent[] } = {}) => {
  const input = createTranscriptInput(initialEvents);
  const {
    collectedConversationTurns$,
    pendingConversationTurn$,
    provisionalTranscriptionSegment$,
  } = input.views;
  const closed = new Subject<void>();
  const state$ = property(
    combineLatest([
      collectedConversationTurns$,
      pendingConversationTurn$,
      provisionalTranscriptionSegment$,
    ]).pipe(
      map(([completedTurns, currentTurn, provisional]) => ({
        completedTurns,
        currentTurn,
        provisional: provisional?.text,
      })),
      takeUntil(closed),
      shareReplay({ bufferSize: 1, refCount: true })
    )
  );
  const timeline$ = property(
    input.events$.pipe(
      scan(projectTranscriptTimeline, [] as readonly TranscriptRecording[]),
      startWith([] as readonly TranscriptRecording[]),
      distinctUntilChanged(),
      takeUntil(closed),
      shareReplay({ bufferSize: 1, refCount: true })
    )
  );
  return {
    ingestSegment: input.ingestSegment,
    updateProvisional: input.updateProvisional,
    flush: input.flush,
    state$,
    events$: input.events$,
    timeline$,
    close: () => {
      input.close();
      closed.next();
      closed.complete();
    },
  };
};
