import { useEffect, useState, type ReactNode } from 'react';
import type { TranscriptionSegment } from '@katakit/transcription';
import { combineLatest, type Observable } from 'rxjs';
import './transcript-column.css';
import { TranscriptTurns } from './TranscriptTurns';

type PendingTurn = Pick<TranscriptionSegment, 'text' | 'startMs'>;

/**
 * A thin column of the conversation so far, in the Local transcription demo's numbered-turn form
 * but newest first, with each turn's start time right-aligned beneath it.
 */
export const TranscriptColumn = ({
  transcript,
  children,
}: {
  /** The transcript ingestion plugin's observables. */
  transcript: {
    conversationTurns$: Observable<TranscriptionSegment[]>;
    currentTurn$: Observable<PendingTurn | undefined>;
    provisional$: Observable<string | undefined>;
  };
  /** A short note about the transcript, shown beneath its turns. */
  children?: ReactNode;
}) => {
  const [state, setState] = useState<{
    completed: TranscriptionSegment[];
    current?: PendingTurn;
    provisional?: string;
  }>({ completed: [] });
  useEffect(() => {
    const subscription = combineLatest([
      transcript.conversationTurns$,
      transcript.currentTurn$,
      transcript.provisional$,
    ]).subscribe(([completed, current, provisional]) =>
      setState({ completed, current, provisional })
    );
    return () => subscription.unsubscribe();
  }, [transcript]);
  const { completed, current, provisional } = state;
  return (
    <aside className="transcript-turns" aria-label="Transcript">
      <h2>Transcript</h2>
      <TranscriptTurns completed={completed} current={current} provisional={provisional} />
      {children}
    </aside>
  );
};
