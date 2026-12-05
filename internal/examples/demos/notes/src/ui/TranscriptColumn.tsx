import type { ReactNode } from 'react';
import { useObservableLatest } from '@katakit/react';
import type { TranscriptionSegment } from '@katakit/transcription';
import type { Observable } from 'rxjs';
import { TranscriptColumn as TranscriptColumnFrame } from './TranscriptColumnFrame';

type PendingTurn = Pick<TranscriptionSegment, 'text' | 'startMs'>;

/**
 * A thin column of the conversation so far, in the Local transcription demo's numbered-turn form
 * but newest first, with each turn's start time to the left of its text.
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
  const completed = useObservableLatest(transcript.conversationTurns$);
  const current = useObservableLatest(transcript.currentTurn$);
  const provisional = useObservableLatest(transcript.provisional$);
  return (
    <TranscriptColumnFrame completed={completed} current={current} provisional={provisional}>
      {children}
    </TranscriptColumnFrame>
  );
};
