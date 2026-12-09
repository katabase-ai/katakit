import type { AliveKatakit, Katakit } from '@katakit/core';
import type { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { useObservableLatest } from './useObservableLatest';
import { TranscriptTurns, type TranscriptTurnsProps } from './widgets/transcript-turns';

/** The configured transcript-ingestion plugin must be registered with this runtime. */
export type TranscriptTurnsFromIngestionProps = Omit<
  TranscriptTurnsProps,
  'completedTurns' | 'currentTurn' | 'provisionalText'
> & {
  runtime: Pick<Katakit | AliveKatakit, 'getObservables'>;
  plugin: ReturnType<typeof makeTranscriptIngestionPlugin>;
};

// Ingestion accepts numeric audio offsets; some hosts use -1 to indicate no source time.
const displayTimes = <T extends { startMs: number; endMs: number }>(turn: T) => ({
  ...turn,
  startMs: turn.startMs < 0 ? undefined : turn.startMs,
  endMs: turn.endMs < 0 ? undefined : turn.endMs,
});

/**
 * Bind the ingestion plugin's three current projections to the same TranscriptTurns widget.
 * The host owns the runtime and capture; this adapter releases only its view subscriptions.
 * Passing a different runtime or plugin switches all three projections together.
 */
export const TranscriptTurnsFromIngestion = ({
  runtime,
  plugin,
  ...options
}: TranscriptTurnsFromIngestionProps) => {
  const views = runtime.getObservables(plugin);
  const completedTurns = useObservableLatest(views.collectedConversationTurns$);
  const currentTurn = useObservableLatest(views.pendingConversationTurn$);
  const provisional = useObservableLatest(views.provisionalTranscriptionSegment$);
  return (
    <TranscriptTurns
      {...options}
      completedTurns={completedTurns.map(displayTimes)}
      currentTurn={currentTurn ? displayTimes(currentTurn) : undefined}
      provisionalText={provisional?.text || undefined}
    />
  );
};
