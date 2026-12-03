import type { ReactNode } from 'react';
import './transcript-turns.css';

type Turn = { id: string; text: string; startMs?: number };
type PendingTurn = { text: string; startMs?: number };

const formatTime = (ms?: number) => {
  if (ms === undefined) return undefined;
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

/**
 * A thin column of the conversation so far, in the Local transcription demo's numbered-turn form
 * but newest first, with each turn's start time to the left of its text.
 */
export const TranscriptTurns = ({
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
  const turns = current ? [...completed, { ...current, id: 'pending' }] : completed;
  return (
    <aside className="transcript-turns" aria-label="Transcript">
      <h2>Transcript</h2>
      <div className="transcript-turns-list" aria-live="polite" aria-relevant="additions text">
        {provisional && (
          <article className="transcript-turn" data-interim="true">
            <span className="transcript-turn-index">··</span>
            <p>{provisional}</p>
          </article>
        )}
        {turns
          .map((turn, index) => ({ turn, number: index + 1 }))
          .toReversed()
          .map(({ turn, number }) => (
            <article className="transcript-turn" data-live={turn.id === 'pending'} key={turn.id}>
              <span className="transcript-turn-index">{String(number).padStart(2, '0')}</span>
              <time>{formatTime(turn.startMs)}</time>
              <p>{turn.text}</p>
            </article>
          ))}
      </div>
      {children}
    </aside>
  );
};
