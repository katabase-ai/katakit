import React, { type ReactNode } from 'react';
import './transcript-turns.css';

export type TranscriptTurn = { id: string | number; text: string; startMs?: number };
export type CurrentTranscriptTurn = { text: string; startMs?: number };

export type TranscriptTurnsProps = {
  /** Completed turns in chronological order. Their IDs remain stable across updates. */
  completed: readonly TranscriptTurn[];
  /** Unfinished turn, if any; numbered after the completed turns. */
  current?: CurrentTranscriptTurn;
  /** Recognition draft, displayed separately from the numbered turns. */
  provisional?: string;
  /** Newest-first for a sidebar, oldest-first for a reading view. Defaults to newest-first. */
  order?: 'newest-first' | 'oldest-first';
  /** Compact sidebar or full-width reading layout. Defaults to compact. */
  layout?: 'compact' | 'full';
  /** Shown only when there is no completed, current, or provisional text. */
  emptyState?: ReactNode;
  /** Optional labels beside the pending and provisional text. */
  currentLabel?: string;
  provisionalLabel?: string;
  /** Override timestamp formatting when a demo has an explicit missing-time message. */
  formatTime?: (ms?: number) => string | undefined;
};

const formatTime = (ms?: number) => {
  if (ms === undefined) return undefined;
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

/**
 * Render transcript turns from plain data, without subscribing to a runtime or owning capture.
 * The parent owns the transcript source, heading, and surrounding page. Completed turns are
 * numbered chronologically even when the compact presentation reverses their visual order;
 * provisional speech is never counted as a turn. Both layouts keep their own reading order and
 * status treatment so a copied demo can use this widget without importing another demo.
 */
export const TranscriptTurns = ({
  completed,
  current,
  provisional,
  order = 'newest-first',
  layout = 'compact',
  emptyState,
  currentLabel,
  provisionalLabel,
  formatTime: timeLabel = formatTime,
}: TranscriptTurnsProps) => {
  const turns: {
    turn: TranscriptTurn | CurrentTranscriptTurn;
    number: number;
    pending: boolean;
  }[] = completed.map((turn, index) => ({ turn, number: index + 1, pending: false }));
  if (current) turns.push({ turn: current, number: turns.length + 1, pending: true });
  const ordered = order === 'newest-first' ? turns.toReversed() : turns;
  const draft = provisional && (
    <article className="transcript-entry" data-interim="true">
      <span className="transcript-entry-index">··</span>
      <span className="transcript-entry-time" aria-hidden="true" />
      <div className="transcript-entry-body">
        <p>{provisional}</p>
        {provisionalLabel && <span className="transcript-entry-status">{provisionalLabel}</span>}
      </div>
    </article>
  );

  return (
    <div
      className="transcript-entries"
      data-layout={layout}
      aria-live="polite"
      aria-relevant="additions text"
    >
      {!turns.length && !provisional && emptyState}
      {order === 'newest-first' && draft}
      {ordered.map(({ turn, number, pending }) => (
        <article
          className="transcript-entry"
          data-live={pending}
          key={pending ? 'pending' : 'id' in turn ? turn.id : number}
        >
          <span className="transcript-entry-index">{String(number).padStart(2, '0')}</span>
          <time className="transcript-entry-time">{timeLabel(turn.startMs)}</time>
          <div className="transcript-entry-body">
            <p>{turn.text}</p>
            {pending && currentLabel && (
              <span className="transcript-entry-status">{currentLabel}</span>
            )}
          </div>
        </article>
      ))}
      {order === 'oldest-first' && draft}
    </div>
  );
};
