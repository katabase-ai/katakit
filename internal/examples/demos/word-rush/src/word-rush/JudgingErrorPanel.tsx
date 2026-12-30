import { useEffect, useRef, useState } from 'react';
import type { WordRushRequestError } from '../wordRushModel';
import './JudgingErrorPanel.css';

/** Transient round failure; the model reply is never included in an event or judge observable. */
export const JudgingErrorPanel = ({
  failure,
  response,
  onRetry,
}: {
  failure: WordRushRequestError;
  response?: string;
  onRetry?: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const [copyResult, setCopyResult] = useState<{
    response: string;
    status: 'copied' | 'failed';
  } | null>(null);
  const copyStatus = copyResult && copyResult.response === response ? copyResult.status : 'idle';
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!copyResult) return;
    const timer = setTimeout(() => setCopyResult(null), 2000);
    return () => clearTimeout(timer);
  }, [copyResult]);
  return (
    <div
      className="word-rush-judging-dock"
      onKeyDown={event => {
        if (open && event.key === 'Escape') {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <span className="word-rush-judging-announcement" role="alert">
        Judging failed. {failure.message} Open judging error for details.
      </span>
      {open && (
        <section className="word-rush-judging-panel" aria-label="Judging error details">
          <div className="word-rush-judging-heading">
            <strong>Judging failed</strong>
            <button type="button" aria-label="Close judging error" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>
          <div className="word-rush-judging-body">
            <p>{failure.message}</p>
            <div className="word-rush-judging-response-heading">
              <h3>Model response</h3>
              {response !== undefined && (
                <button
                  type="button"
                  aria-label="Copy model response"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(response);
                      setCopyResult({ response, status: 'copied' });
                    } catch {
                      setCopyResult({ response, status: 'failed' });
                    }
                  }}
                >
                  {copyStatus === 'copied' ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>
            <pre aria-label="Model response">{response ?? 'No model response available.'}</pre>
            {copyStatus === 'copied' && <span role="status">Model response copied.</span>}
            {copyStatus === 'failed' && (
              <p role="alert">Could not copy. Select the model response and copy it instead.</p>
            )}
          </div>
          <div className="word-rush-judging-actions">
            {onRetry ? (
              <button type="button" onClick={onRetry}>
                Retry judging
              </button>
            ) : (
              <span>
                {failure.policy.restart
                  ? 'Start a new round to reconnect the judge.'
                  : 'This failure cannot be retried.'}
              </span>
            )}
          </div>
        </section>
      )}
      <button
        ref={trigger}
        type="button"
        className="word-rush-judging-trigger"
        aria-label="Judging error"
        aria-expanded={open}
        onClick={() => setOpen(current => !current)}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
          <path
            d="M12 3 2 21h20L12 3Zm0 6v5m0 3v.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
};
