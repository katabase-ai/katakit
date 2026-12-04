import type { TranscriptTurn } from './extractionPlugin';
import { formatTime } from './extractionModel';
import { TranscriptTurns } from './ui/TranscriptTurns';

/** A local view of the already-bound transcript, matching the gallery's numbered-turn column. */
export const TranscriptColumn = ({
  turns,
  current,
  provisional,
}: {
  turns: readonly TranscriptTurn[];
  current?: Pick<TranscriptTurn, 'text' | 'startMs'>;
  provisional?: string;
}) => (
  <aside className="extraction-transcript" aria-label="Transcript">
    <h2>Transcript</h2>
    <TranscriptTurns
      completed={turns}
      current={current}
      provisional={provisional}
      formatTime={formatTime}
      emptyState={<p className="extraction-hint">Your words will appear here…</p>}
    />
  </aside>
);
