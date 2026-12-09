import * as React from 'react';
import {
  TranscriptTurns,
  type CurrentTranscriptTurn,
  type TranscriptTurn,
} from './TranscriptTurns';
import './transcript-column.css';

/** Plain-data transcript frame shared by editable demos; hosts own their subscriptions. */
export const TranscriptColumn = ({
  completed,
  current,
  provisional,
  children,
}: {
  completed: readonly TranscriptTurn[];
  current?: CurrentTranscriptTurn;
  provisional?: string;
  /** A short note about the transcript, shown beneath its turns. */
  children?: React.ReactNode;
}) => (
  <aside className="transcript-turns" aria-label="Transcript">
    <h2>Transcript</h2>
    <TranscriptTurns completed={completed} current={current} provisional={provisional} />
    {children}
  </aside>
);
