import { useState } from 'react';
import { ShadowRootHost } from '../../shadow-root-host';
import { transcriptTurnsStyles } from './styles';
import stylesheet from 'virtual:katakit-stylesheet';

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
  const [announcement, setAnnouncement] = useState(() => ({
    ids: completedTurns.map(turn => turn.id),
    text: '',
  }));
  const previous = announcement.ids;
  if (
    previous.length !== completedTurns.length ||
    previous.some((id, index) => id !== completedTurns[index]?.id)
  ) {
    const appended =
      previous.length < completedTurns.length &&
      previous.every((id, index) => id === completedTurns[index]?.id);
    // React retries this component before committing, so the live region never
    // commits an announcement for a superseded render or stale turn list.
    setAnnouncement({
      ids: completedTurns.map(turn => turn.id),
      text: appended
        ? completedTurns
            .slice(previous.length)
            .map(
              (turn, index) =>
                `Turn ${previous.length + index + 1}: ${showParticipants && turn.participantName ? `${turn.participantName}: ` : ''}${turn.text}`
            )
            .join(' ')
        : '',
    });
  }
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
  const entryClasses = `entry grid col-span-full grid-cols-subgrid items-baseline border-b px-[.8rem] py-[.6rem] last:border-b-0 ${layout === 'full' ? 'px-4 py-[.8rem]' : 'max-[420px]:px-[.55rem]'}`;
  const draft = showDraft && provisionalText && (
    <article className={entryClasses} data-state="provisional">
      {showIndices && <span className="index min-w-[2ch] tabular-nums" aria-hidden="true" />}
      {showTimestamps && <span className="time min-w-[5ch] tabular-nums" aria-hidden="true" />}
      {showDuration && (
        <span className="duration min-w-[4ch] text-right tabular-nums" aria-hidden="true" />
      )}
      {showParticipants && (
        <span
          className="participant min-w-0 max-w-32 truncate"
          aria-hidden={!provisionalParticipantName}
        >
          {provisionalParticipantName}
        </span>
      )}
      <div className="body min-w-0">
        <p className="m-0 break-anywhere">{provisionalText}</p>
        {provisionalLabel && (
          <span className="meta mt-[.3rem] flex flex-wrap gap-2 text-[11px]">
            {provisionalLabel}
          </span>
        )}
      </div>
    </article>
  );
  return (
    <section
      className={`transcript grid min-w-0 border rounded-lg ${layout === 'full' ? 'gap-x-4' : 'gap-x-[.6rem] max-[420px]:gap-x-[.4rem] max-h-96 overflow-y-auto [scrollbar-width:thin]'}`}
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
        {announcement.text}
      </span>
      {!turns.length && !provisionalText && (
        <p className="empty col-span-full m-0 px-4 py-[.9rem]">{emptyMessage}</p>
      )}
      {order === 'newest-first' && draft}
      {ordered.map(({ turn, number, state }) => {
        const startMs = validTime(turn.startMs);
        const endMs = validTime(turn.endMs);
        const start = showTimestamps ? formatTime(startMs) : undefined;
        const duration = showDuration ? durationLabel(startMs, endMs) : undefined;
        return (
          <article
            className={entryClasses}
            data-state={state}
            key={state === 'current' ? 'current' : 'id' in turn ? turn.id : number}
          >
            {showIndices && (
              <span className="index min-w-[2ch] tabular-nums" aria-label={`Turn ${number}`}>
                {String(number).padStart(2, '0')}
              </span>
            )}
            {showTimestamps && (
              <span className="time min-w-[5ch] tabular-nums" aria-hidden={start === undefined}>
                {start}
              </span>
            )}
            {showDuration && (
              <span
                className="duration min-w-[4ch] text-right tabular-nums"
                aria-label={duration ? `Duration ${duration}` : undefined}
                aria-hidden={duration === undefined}
              >
                {duration}
              </span>
            )}
            {showParticipants && (
              <span
                className="participant min-w-0 max-w-32 truncate"
                aria-hidden={!turn.participantName}
              >
                {turn.participantName}
              </span>
            )}
            <div className="body min-w-0">
              <p className="m-0 break-anywhere">{turn.text}</p>
              {state === 'current' && currentLabel && (
                <span className="meta mt-[.3rem] flex flex-wrap gap-2 text-[11px]">
                  {currentLabel}
                </span>
              )}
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
  return (
    <ShadowRootHost data-katakit-transcript-turns="">
      <link rel="stylesheet" href={stylesheet} />
      <style>{transcriptTurnsStyles}</style>
      <TranscriptTurnsView {...props} />
    </ShadowRootHost>
  );
};
