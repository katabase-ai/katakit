import type { ReactNode } from 'react';
import './transcript-column.css';
import { TranscriptTurns } from './TranscriptTurns';

type Turn = { id: string; text: string; startMs?: number };
type PendingTurn = { text: string; startMs?: number };

/**
 * A thin column of the conversation so far, in the Local transcription demo's numbered-turn form
 * but newest first, with each turn's start time right-aligned beneath it.
 */
export const TranscriptColumn = ({
  completed,
  current,
  provisional,
  children,
}: {
  completed: Turn[];
  current?: PendingTurn;
  provisional?: string;
  /** A short note about the transcript, shown beneath its turns. */
  children?: ReactNode;
}) => {
  return (
    <aside className="transcript-turns" aria-label="Transcript">
      <h2>Transcript</h2>
      <TranscriptTurns completed={completed} current={current} provisional={provisional} />
      {children}
    </aside>
  );
};
