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
 * but newest first, with each turn's start time right-aligned beneath it.
 */
export const TranscriptTurns = ({
  completed,
  current,
  provisional,
  provisionalSources = [],
  children,
}: {
  completed: Turn[];
  current?: PendingTurn;
  provisional?: string;
  /** Separate, transient recognition drafts from simultaneously running inputs. */
  provisionalSources?: readonly { id: string; label: string; text: string }[];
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
        {provisionalSources.map(draft => (
          <article className="transcript-turn" data-interim="true" key={draft.id}>
            <span className="transcript-turn-index">··</span>
            <p>
              {draft.label}: {draft.text}
            </p>
          </article>
        ))}
        {turns
          .map((turn, index) => ({ turn, number: index + 1 }))
          .toReversed()
          .map(({ turn, number }) => (
            <article className="transcript-turn" key={turn.id}>
              <span className="transcript-turn-index">{String(number).padStart(2, '0')}</span>
              <p>{turn.text}</p>
              <time>{formatTime(turn.startMs)}</time>
            </article>
          ))}
      </div>
      {children}
    </aside>
  );
};
