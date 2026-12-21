import { useId, type ReactNode } from 'react';
import { TranscriptTurns, useObservableLatest } from '@katakit/react';
import type { createTranscriptionDemo } from './createTranscriptionDemo';
import styles from './transcription.module.css';

type Props = {
  runtime: ReturnType<typeof createTranscriptionDemo>;
  controls?: ReactNode;
  introduction?: ReactNode;
  afterFirstSpeech?: ReactNode;
  /** Show the title and intro text above the controls (default: true). Set false when the parent renders that heading. */
  showIntroduction?: boolean;
};

/** Instance-owned presentation; the caller supplies capture controls and releases the runtime. */
export const TranscriptView = ({
  runtime,
  controls,
  introduction,
  afterFirstSpeech,
  showIntroduction = true,
}: Props) => {
  return (
    <section
      className={`transcription-demo ${styles.transcriptionDemo}`}
      aria-labelledby={showIntroduction ? 'title' : undefined}
      aria-label={showIntroduction ? undefined : 'Local transcription'}
    >
      {showIntroduction && (
        <div className={styles.intro}>
          {introduction ?? (
            <>
              <h1 id="title">Conversation, in text.</h1>
              <p>Record in your browser. Read each conversation turn as it finishes.</p>
            </>
          )}
        </div>
      )}

      {controls}

      <TranscriptPanel runtime={runtime} afterFirstSpeech={afterFirstSpeech} />
    </section>
  );
};

export const TranscriptPanel = ({
  runtime,
  title = 'Transcript',
  controls,
  afterFirstSpeech,
}: Pick<Props, 'runtime' | 'controls' | 'afterFirstSpeech'> & { title?: string }) => {
  const heading = useId();
  const { completedTurns, currentTurn, provisional } = useObservableLatest(runtime.state$);
  return (
    <section aria-labelledby={heading}>
      <div className={styles.transcriptHeading}>
        <h2 id={heading}>{title}</h2>
        <span>
          {completedTurns.length} completed {completedTurns.length === 1 ? 'turn' : 'turns'}
        </span>
      </div>
      {controls}
      <TranscriptTurns
        label={title}
        completedTurns={completedTurns}
        currentTurn={currentTurn ?? undefined}
        provisionalText={provisional}
        order="oldest-first"
        layout="full"
        emptyMessage="Start listening to see your transcript."
      />
      {(completedTurns.length > 0 || currentTurn || provisional) && afterFirstSpeech}
    </section>
  );
};
