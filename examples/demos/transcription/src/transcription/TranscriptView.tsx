import type { ReactNode } from 'react';
import { Subscribe } from '@react-rxjs/core';
import type { createTranscriptionDemo } from './createTranscriptionDemo';
import styles from './transcription.module.css';
import { TranscriptTimeline } from './TranscriptTimeline';

const formatTime = (ms?: number) => {
  if (ms === undefined) return undefined;
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

type Props = {
  runtime: ReturnType<typeof createTranscriptionDemo>;
  controls?: ReactNode;
  introduction?: ReactNode;
  afterFirstSpeech?: ReactNode;
  /** Show the title and intro text above the controls (default: true). Set false when the parent renders that heading. */
  showIntroduction?: boolean;
};

/** Instance-owned presentation; the caller supplies capture controls and releases the runtime. */
export const TranscriptView = (props: Props) => (
  <Subscribe source$={props.runtime.transcript$}>
    <TranscriptContent {...props} />
  </Subscribe>
);

const TranscriptContent = ({
  runtime,
  controls,
  introduction,
  afterFirstSpeech,
  showIntroduction = true,
}: Props) => {
  const { completedTurns, currentTurn, provisional } = runtime.useTranscript();
  const turns = currentTurn ? [...completedTurns, currentTurn] : completedTurns;
  // A draft is a replacement snapshot, not an append-only sequence of recognized words.
  const draftWords = provisional?.trim().split(/\s+/u).filter(Boolean) ?? [];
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

      {draftWords.length > 0 && (
        <section className={styles.provisional} aria-label="Provisional utterance">
          <div className={styles.provisionalHeading}>
            <h2>Utterance</h2>
            <span>Provisional · words may change</span>
          </div>
          <p className={styles.provisionalWords} aria-live="polite" aria-atomic="true">
            {draftWords.map((word, index) => (
              <span key={index}>{word} </span>
            ))}
          </p>
        </section>
      )}

      <TranscriptTimeline runtime={runtime} />

      <section aria-labelledby="transcript-heading">
        <div className={styles.transcriptHeading}>
          <h2 id="transcript-heading">Transcript</h2>
          <span>{completedTurns.length} completed turns</span>
        </div>

        {!turns.length && !provisional ? (
          <div className={styles.emptyState}>
            <p>Your conversation will appear here.</p>
            <span>Speak naturally; short transcript fragments will be grouped into turns.</span>
          </div>
        ) : (
          <div aria-live="polite" aria-relevant="additions text">
            {turns.map((turn, index) => (
              <article className={styles.turn} key={'id' in turn ? String(turn.id) : 'pending'}>
                <span className={styles.turnIndex}>{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <p>{turn.text}</p>
                  {turn === currentTurn && <span className={styles.working}>Turn in progress</span>}
                </div>
                <time>{formatTime(turn.startMs)}</time>
              </article>
            ))}
          </div>
        )}
      </section>
      {(turns.length > 0 || Boolean(provisional)) && afterFirstSpeech}
    </section>
  );
};
