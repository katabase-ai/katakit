import type { ReactNode } from 'react';
import { useObservableLatest } from '@katakit/react';
import Markdown from 'react-markdown';
import { TranscriptColumn } from './ui/TranscriptColumn';
import type { createNotesDemo } from './createNotesDemo';
import type { NotesConnectionFeedback } from './NotesConnectionOwner';
import './style.css';

/** A persistent view of this visit's notes and transcript, including before model readiness. */
export const NotesView = ({
  runtime,
  configured,
  controls,
  connecting,
  admissionError,
  connectionHelp,
  renderModelControls = controls => controls,
  showIntroduction = true,
}: NotesConnectionFeedback & {
  runtime: ReturnType<typeof createNotesDemo>;
  configured: boolean;
  controls?: ReactNode;
  connectionHelp?: ReactNode;
  /** A host can wrap connection status with verification and allowance information. */
  renderModelControls?: (controls: ReactNode) => ReactNode;
  /** Embedded hosts can supply their own page header. */
  showIntroduction?: boolean;
}) => {
  const outline = useObservableLatest(runtime.outline$);
  const markdown = useObservableLatest(runtime.markdown$);
  const request = useObservableLatest(runtime.request$);

  // Retries already ran on their own; what is left is a failure the visitor can only wait out or
  // give another chance by listening again.
  const failure = admissionError ?? (request.status === 'paused' ? request.failure : undefined);
  const modelControls = (
    <section className="structured-notes-model-controls" aria-label="Notes connection">
      <div role="status" aria-live="polite">
        {connecting && <p>Connecting notes…</p>}
        {failure && (
          <p>
            {failure.message || 'Notes are delayed.'}
            {!failure.policy.terminal && ' Pause and resume to try again.'}
          </p>
        )}
      </div>
      {!configured &&
        (connectionHelp ?? (
          <p>No model connection is configured. You can still transcribe locally.</p>
        ))}
    </section>
  );

  return (
    <section className="structured-notes" aria-label="Structured notes">
      {showIntroduction && (
        <>
          <h1>Structured notes</h1>
          <p className="structured-notes-intro">
            Talk through a plan: what needs to happen, when, and what comes next. Notes take shape
            as you finish each thought.
          </p>
        </>
      )}
      {controls}
      <div className="structured-notes-layout">
        <div>
          <div className="structured-notes-heading">
            <h2>Notes</h2>
            {(outline.length > 0 || request.failure?.policy.clearable) && (
              <button type="button" onClick={runtime.notes.clear}>
                Clear notes
              </button>
            )}
          </div>
          {renderModelControls(modelControls)}
          <section className="structured-notes-output" aria-label="Structured notes output">
            {!outline.length && (
              <p className="structured-notes-empty">Your notes will appear here…</p>
            )}
            <div aria-live="polite" aria-relevant="additions text">
              <Markdown skipHtml>{markdown}</Markdown>
            </div>
          </section>
        </div>
        <TranscriptColumn transcript={runtime.transcript}>
          <p className="structured-notes-hint">Spell out a misheard name to correct the note.</p>
        </TranscriptColumn>
      </div>
    </section>
  );
};
