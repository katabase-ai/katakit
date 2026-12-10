import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { transcriptTurnsStyles } from './styles';

/** A completed turn, supplied in chronological order with a stable ID. */
export type TranscriptTurn = {
  id: string | number;
  text: string;
  /** Caller-supplied display name; omit when no participant is known. */
  participantName?: string;
  /** Audio time in milliseconds; omit when the caller has no trustworthy timing. */
  startMs?: number;
  /** Audio end on the same clock as startMs. Duration includes gaps between segments. */
  endMs?: number;
};

/** Finalized segments still waiting to become a completed turn. */
export type CurrentTranscriptTurn = Pick<
  TranscriptTurn,
  'text' | 'startMs' | 'endMs' | 'participantName'
>;

/** Caller-owned transcript content; the widget never acquires a runtime or microphone. */
export type TranscriptTurnsContent = {
  completedTurns: readonly TranscriptTurn[];
  currentTurn?: CurrentTranscriptTurn;
  /** Revisable recognition text, not a numbered turn and not necessarily timed. */
  provisionalText?: string;
  /** Caller-supplied display name for provisional text, when known. */
  provisionalParticipantName?: string;
};

/** Bounded display options for Katakit's isolated transcript widget. */
export type TranscriptTurnsProps = TranscriptTurnsContent & {
  /** Newest-first by default; numbering always follows chronological input. */
  order?: 'newest-first' | 'oldest-first';
  /** Compact scrolling panel by default; full grows with its contents. */
  layout?: 'compact' | 'full';
  /** Show the chronological turn-number column; defaults to true. */
  showIndices?: boolean;
  /** Show the turn's starting audio time; defaults to true. */
  showTimestamps?: boolean;
  /** Show elapsed audio time in a column after the start time; includes pauses, defaults to false. */
  showDuration?: boolean;
  /** Show caller-supplied participant names in an aligned column; defaults to false. */
  showParticipants?: boolean;
  /** Show at most the newest N rows, including current and provisional; omit for all rows. */
  maxRows?: number;
  /** Return undefined for absent or deliberately hidden timestamps. */
  formatTime?: (ms?: number) => string | undefined;
  /** Accessible name inside the shadow root; defaults to Transcript. */
  label?: string;
  /** Message when all three content inputs are empty; defaults to No turns yet. */
  emptyMessage?: string;
  currentLabel?: string;
  provisionalLabel?: string;
};

const defaultTime = (ms?: number) => {
  if (ms === undefined) return undefined;
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

const validTime = (ms?: number) =>
  ms !== undefined && Number.isFinite(ms) && ms >= 0 ? ms : undefined;

const durationLabel = (start?: number, end?: number) =>
  start !== undefined && end !== undefined && end >= start
    ? `${((end - start) / 1000).toFixed(1)}s`
    : undefined;

const TranscriptTurnsView = ({
  completedTurns,
  currentTurn,
  provisionalText,
  provisionalParticipantName,
  order = 'newest-first',
  layout = 'compact',
  showIndices = true,
  showTimestamps = true,
  showDuration = false,
  showParticipants = false,
  maxRows,
  formatTime = defaultTime,
  label = 'Transcript',
  emptyMessage = 'No turns yet.',
  currentLabel,
  provisionalLabel,
}: TranscriptTurnsProps) => {
  const previousCompletedIds = useRef(completedTurns.map(turn => turn.id));
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    const previous = previousCompletedIds.current;
    const appended =
      previous.length <= completedTurns.length &&
      previous.every((id, index) => id === completedTurns[index]?.id);
    if (appended && completedTurns.length > previous.length)
      setAnnouncement(
        completedTurns
          .slice(previous.length)
          .map(
            (turn, index) =>
              `Turn ${previous.length + index + 1}: ${showParticipants && turn.participantName ? `${turn.participantName}: ` : ''}${turn.text}`
          )
          .join(' ')
      );
    else if (!appended || completedTurns.length < previous.length) setAnnouncement('');
    previousCompletedIds.current = completedTurns.map(turn => turn.id);
  }, [completedTurns, showParticipants]);
  const turns: {
    turn: TranscriptTurn | CurrentTranscriptTurn;
    number: number;
    state: 'completed' | 'current';
  }[] = completedTurns.map((turn, index) => ({ turn, number: index + 1, state: 'completed' }));
  if (currentTurn) turns.push({ turn: currentTurn, number: turns.length + 1, state: 'current' });
  const rowLimit =
    maxRows !== undefined && Number.isSafeInteger(maxRows) && maxRows >= 0
      ? maxRows
      : turns.length + Number(Boolean(provisionalText));
  const showDraft = Boolean(provisionalText) && rowLimit > 0;
  const turnLimit = Math.max(0, rowLimit - Number(showDraft));
  const visibleTurns = turnLimit ? turns.slice(-turnLimit) : [];
  const ordered = order === 'newest-first' ? visibleTurns.toReversed() : visibleTurns;
  const draft = showDraft && provisionalText && (
    <article className="entry" data-state="provisional">
      {showIndices && <span className="index" aria-hidden="true" />}
      {showTimestamps && <span className="time" aria-hidden="true" />}
      {showDuration && <span className="duration" aria-hidden="true" />}
      {showParticipants && (
        <span className="participant" aria-hidden={!provisionalParticipantName}>
          {provisionalParticipantName}
        </span>
      )}
      <div className="body">
        <p>{provisionalText}</p>
        {provisionalLabel && <span className="meta">{provisionalLabel}</span>}
      </div>
    </article>
  );
  return (
    <section
      className="transcript"
      data-layout={layout}
      aria-label={label}
      style={{
        gridTemplateColumns: [
          showIndices && 'max-content',
          showTimestamps && 'max-content',
          showDuration && 'max-content',
          showParticipants && 'minmax(0, max-content)',
          'minmax(0, 1fr)',
        ]
          .filter(Boolean)
          .join(' '),
      }}
    >
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
      {!turns.length && !provisionalText && <p className="empty">{emptyMessage}</p>}
      {order === 'newest-first' && draft}
      {ordered.map(({ turn, number, state }) => {
        const startMs = validTime(turn.startMs);
        const endMs = validTime(turn.endMs);
        const start = showTimestamps ? formatTime(startMs) : undefined;
        const duration = showDuration ? durationLabel(startMs, endMs) : undefined;
        return (
          <article
            className="entry"
            data-state={state}
            key={state === 'current' ? 'current' : 'id' in turn ? turn.id : number}
          >
            {showIndices && (
              <span className="index" aria-label={`Turn ${number}`}>
                {String(number).padStart(2, '0')}
              </span>
            )}
            {showTimestamps && (
              <span className="time" aria-hidden={start === undefined}>
                {start}
              </span>
            )}
            {showDuration && (
              <span
                className="duration"
                aria-label={duration ? `Duration ${duration}` : undefined}
                aria-hidden={duration === undefined}
              >
                {duration}
              </span>
            )}
            {showParticipants && (
              <span className="participant" aria-hidden={!turn.participantName}>
                {turn.participantName}
              </span>
            )}
            <div className="body">
              <p>{turn.text}</p>
              {state === 'current' && currentLabel && <span className="meta">{currentLabel}</span>}
            </div>
          </article>
        );
      })}
      {order === 'oldest-first' && draft}
    </section>
  );
};

/**
 * Render caller-supplied turns as a Katakit-styled widget inside an isolated shadow root.
 * The host owns data, capture, and runtime lifetime; unmounting releases only this view.
 * Enabled metadata columns align across rows; missing values leave empty cells.
 * Draft revisions are intentionally not live-announced on every update.
 */
export const TranscriptTurns = (props: TranscriptTurnsProps) => {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const host = useCallback((node: HTMLDivElement | null) => {
    if (node) setRoot(node.shadowRoot ?? node.attachShadow({ mode: 'open' }));
  }, []);
  return (
    <div ref={host} data-katakit-transcript-turns="">
      {root &&
        createPortal(
          <>
            <style>{transcriptTurnsStyles}</style>
            <TranscriptTurnsView {...props} />
          </>,
          root
        )}
    </div>
  );
};
