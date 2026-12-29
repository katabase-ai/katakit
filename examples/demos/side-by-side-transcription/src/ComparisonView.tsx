import { useId, type ReactNode } from 'react';
import { TranscriptTurns, useObservableLatest } from '@katakit/react';
import type { Comparison } from './createComparison';
import { transcriptionModels, type TranscriptionModel } from './ui/TranscriptionModel';
import styles from './comparison.module.css';

export const comparisonTitle = 'Side-by-side transcription';
export const comparisonDescription =
  'Say a sentence once. Compare how two models transcribe the same audio, from the first draft to the finished turn.';

type Selection = {
  model: TranscriptionModel;
  select: (model: TranscriptionModel) => void;
  status?: ReactNode;
};

export const ComparisonView = ({
  runtime,
  a,
  b,
  locked,
}: {
  runtime: Comparison;
  a: Selection;
  b: Selection;
  locked: boolean;
}) => (
  <div className={styles.comparison}>
    <Panel title="Model A" input={runtime.a} selection={a} other={b.model} locked={locked} />
    <Panel title="Model B" input={runtime.b} selection={b} other={a.model} locked={locked} />
  </div>
);

const Panel = ({
  title,
  input,
  selection: { model, select, status },
  other,
  locked,
}: {
  title: string;
  input: Comparison['a'];
  selection: Selection;
  other: TranscriptionModel;
  locked: boolean;
}) => {
  const heading = useId();
  const completed = useObservableLatest(input.views.collectedConversationTurns$);
  const pending = useObservableLatest(input.views.pendingConversationTurn$);
  const draft = useObservableLatest(input.views.provisionalTranscriptionSegment$);
  return (
    <section aria-labelledby={heading}>
      <div className={styles.heading}>
        <h2 id={heading}>{title}</h2>
        <span>
          {completed.length} completed {completed.length === 1 ? 'turn' : 'turns'}
        </span>
      </div>
      <select
        aria-label={title}
        value={model.id}
        disabled={locked}
        onChange={event => {
          const next = transcriptionModels.find(choice => choice.id === event.target.value);
          if (next && next.id !== model.id && next.id !== other.id) select(next);
        }}
      >
        {transcriptionModels.map(choice => (
          <option key={choice.id} value={choice.id} disabled={choice.id === other.id}>
            {choice.label}
          </option>
        ))}
      </select>
      {status}
      <TranscriptTurns
        label={title}
        completedTurns={completed}
        currentTurn={pending ?? undefined}
        provisionalText={draft?.text}
        order="oldest-first"
        layout="full"
        emptyMessage="Start listening to see your transcript."
      />
    </section>
  );
};
