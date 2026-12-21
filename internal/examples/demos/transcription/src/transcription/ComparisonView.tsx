import type { ReactNode } from 'react';
import { transcriptionModels, type TranscriptionModel } from '../ui/TranscriptionModel';
import { createTranscriptionDemo } from './createTranscriptionDemo';
import { TranscriptPanel } from './TranscriptView';
import styles from './transcription.module.css';

export const comparisonTitle = 'Side-by-side transcription';
export const comparisonDescription =
  'Say a sentence once. Compare how two models transcribe the same audio, from the first draft to the finished turn.';

/** One log per recognizer: neither drafts nor turn boundaries are shared. */
export const createComparison = () => {
  const a = createTranscriptionDemo();
  const b = createTranscriptionDemo();
  return {
    a,
    b,
    flush: () => {
      a.flush();
      b.flush();
    },
    close: () => {
      a.close();
      b.close();
    },
  };
};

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
  runtime: ReturnType<typeof createComparison>;
  a: Selection;
  b: Selection;
  locked: boolean;
}) => (
  <div className={`${styles.transcriptionDemo} ${styles.comparison}`}>
    {([a, b] as const).map(({ model, select, status }, index) => {
      const title = index === 0 ? 'Model A' : 'Model B';
      const other = index === 0 ? b : a;
      return (
        <TranscriptPanel
          key={title}
          title={title}
          runtime={index === 0 ? runtime.a : runtime.b}
          controls={
            <>
              <select
                aria-label={title}
                value={model.id}
                disabled={locked}
                onChange={event => {
                  const next = transcriptionModels.find(choice => choice.id === event.target.value);
                  if (next && next !== model && next !== other.model) select(next);
                }}
              >
                {transcriptionModels.map(choice => (
                  <option key={choice.id} value={choice.id} disabled={choice === other.model}>
                    {choice.label}
                  </option>
                ))}
              </select>
              {status}
            </>
          }
        />
      );
    })}
  </div>
);
