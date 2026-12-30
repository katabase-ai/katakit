import type { TranscriptTurn } from './extractionPlugin';
import { TranscriptTurns } from '@katakit/react';
import { formatTime } from './extractionModel';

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
      completedTurns={turns}
      currentTurn={current}
      provisionalText={provisional}
      formatTime={formatTime}
      emptyMessage="Your words will appear here…"
    />
  </aside>
);
