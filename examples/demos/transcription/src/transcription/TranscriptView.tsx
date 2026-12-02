import type { ReactNode } from 'react';
import { useObservableLatest } from '@katakit/react';
import type { createTranscriptionDemo } from './createTranscriptionDemo';
import { TranscriptTurns } from '../ui/TranscriptTurns';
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
  const { completedTurns, currentTurn, provisional } = useObservableLatest(runtime.state$);
  const turns = currentTurn ? [...completedTurns, currentTurn] : completedTurns;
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

      <section aria-labelledby="transcript-heading">
        <div className={styles.transcriptHeading}>
          <h2 id="transcript-heading">Transcript</h2>
          <span>{completedTurns.length} completed turns</span>
        </div>

        <TranscriptTurns
          completed={completedTurns}
          current={currentTurn ?? undefined}
          provisional={provisional}
          order="oldest-first"
          layout="full"
          currentLabel="Turn in progress"
          provisionalLabel="Listening"
          emptyState={
            <div className={styles.emptyState}>
              <p>Your conversation will appear here.</p>
              <span>Speak naturally; short transcript fragments will be grouped into turns.</span>
            </div>
          }
        />
      </section>
      {(turns.length > 0 || Boolean(provisional)) && afterFirstSpeech}
    </section>
  );
};
