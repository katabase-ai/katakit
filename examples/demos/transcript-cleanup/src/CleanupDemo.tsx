import { useEffect, useState, type ReactNode } from 'react';
import { useObservableLatest } from '@katakit/react';
import type { CleanupRuntime } from './createCleanupDemo';
import type { CleanupConnect } from './cleanupModel';
import { cleanupPresets, promptFor, type CleanupPreset } from './presets';
import styles from './cleanup.module.css';

export type CleanupDemoProps = {
  runtime: CleanupRuntime;
  connect?: CleanupConnect;
  controls?: ReactNode;
  listening?: boolean;
  captureBusy?: boolean;
  showIntroduction?: boolean;
  connectionHelp?: ReactNode;
  renderModelControls?: (controls: ReactNode) => ReactNode;
};

/** A prompt choice is a draft; only an accepted model result becomes recorded content. */
export const CleanupDemo = ({
  runtime,
  connect,
  controls,
  listening = false,
  captureBusy = false,
  showIntroduction = true,
  connectionHelp,
  renderModelControls = controls => controls,
}: CleanupDemoProps) => {
  const state = useObservableLatest(runtime.state$);
  const [preset, setPreset] = useState<CleanupPreset>('Clean transcript');
  const [custom, setCustom] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [copyFallback, setCopyFallback] = useState(false);
  const [message, setMessage] = useState('');
  const busy = state.request.phase !== 'idle';
  const result = state.result;
  const changed =
    !!result &&
    (state.stale || preset !== result.preset || promptFor(preset, custom) !== result.prompt);
  const canRun =
    !!connect &&
    !!state.segments.length &&
    !state.provisional.trim() &&
    !listening &&
    !captureBusy &&
    !busy &&
    !state.request.error?.policy.terminal &&
    !!promptFor(preset, custom) &&
    promptFor(preset, custom).length <= 2000;

  useEffect(() => {
    runtime.cancel(true);
    return () => runtime.cancel();
  }, [runtime, connect]);
  useEffect(() => {
    if (listening) runtime.cancel();
  }, [runtime, listening]);

  const clear = () => {
    runtime.clear();
    setConfirmClear(false);
    setCopyFallback(false);
    setMessage('Dictation cleared. Your prompt choice is unchanged.');
  };
  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setMessage('Result copied.');
    } catch {
      setCopyFallback(true);
      setMessage('Select the result in the field below to copy it.');
    }
  };

  return (
    <section className={styles.demo} aria-label="Transcript cleanup">
      {showIntroduction && (
        <header className={styles.intro}>
          <h1>Transcript cleanup</h1>
          <p>
            Turn spoken text into something easier to share. Try different prompts and compare the
            result with what you said.
          </p>
        </header>
      )}
      <p className={styles.guidance}>Dictate, pause, choose a prompt, then run cleanup.</p>
      {controls && <div className={styles.controls}>{controls}</div>}
      <div className={styles.setup}>
        <label className={styles.field}>
          Cleanup prompt
          <select
            className="site-select"
            value={preset}
            onChange={event => {
              runtime.cancel();
              setPreset(event.target.value as CleanupPreset);
            }}
          >
            {Object.keys(cleanupPresets).map(name => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            <option value="Custom">Custom</option>
          </select>
        </label>
        {preset === 'Custom' ? (
          <div className={styles.custom}>
            <label className={styles.field}>
              Instructions for the model
              <textarea
                rows={4}
                maxLength={2000}
                placeholder="For example: clean up this dictation, keep names and dates, and use short paragraphs."
                value={custom}
                onChange={event => {
                  runtime.cancel();
                  setCustom(event.target.value);
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                runtime.cancel();
                setCustom(cleanupPresets['Clean transcript'].prompt);
              }}
            >
              Start from Clean transcript
            </button>
          </div>
        ) : (
          <p className={styles.hint}>{cleanupPresets[preset].description}</p>
        )}
        <details className={styles.prompt}>
          <summary>View prompt instructions</summary>
          <p>{promptFor(preset, custom) || 'Write custom instructions to run this prompt.'}</p>
        </details>
        <div className={styles.actions}>
          <button
            type="button"
            className={`${styles.primary} site-button site-button--blue`}
            disabled={!canRun}
            onClick={() => {
              setCopyFallback(false);
              setMessage('');
              if (connect) void runtime.run(preset, custom, connect);
            }}
          >
            {state.request.phase === 'connecting'
              ? 'Connecting…'
              : state.request.phase === 'running'
                ? 'Cleaning up…'
                : 'Run cleanup'}
          </button>
          {busy && (
            <button type="button" onClick={() => runtime.cancel()}>
              Cancel
            </button>
          )}
        </div>
        {renderModelControls(
          <>
            <p className={styles.hint}>
              Audio stays on your device. Running cleanup sends transcript text and the selected
              instructions to a remote model; review the result before using it.
            </p>
            {!connect &&
              (connectionHelp ?? (
                <p className={styles.hint}>
                  No model connection is configured. You can still dictate locally.
                </p>
              ))}
            {state.request.error && (
              <p role="alert" className={styles.error}>
                {state.request.error.message}
              </p>
            )}
          </>
        )}
      </div>
      <div className={styles.columns}>
        <section className={styles.panel} aria-label="Original transcript">
          <div className={styles.panelHeading}>
            <h2>Original transcript</h2>
          </div>
          {state.transcript ? (
            <p className={styles.transcript}>{state.transcript}</p>
          ) : (
            <p className={styles.empty}>Your words will appear here.</p>
          )}
          {state.provisional && <p className={styles.provisional}>{state.provisional}</p>}
        </section>
        <section className={styles.panel} aria-label="Cleanup result">
          <div className={styles.panelHeading}>
            <h2>Result</h2>
            {result && <span>Run with {result.preset}</span>}
          </div>
          {changed && (
            <p className={styles.hint}>
              The dictation or prompt changed. This is the previous result; run cleanup to update
              it.
            </p>
          )}
          {result ? (
            <>
              <p className={styles.result}>{result.text}</p>
              <details className={styles.prompt}>
                <summary>Prompt used for this result</summary>
                <p>{result.prompt}</p>
              </details>
              <button type="button" onClick={() => void copy()}>
                Copy result
              </button>
              {copyFallback && (
                <label className={styles.field}>
                  Copy from here
                  <textarea
                    readOnly
                    rows={4}
                    value={result.text}
                    onFocus={e => e.currentTarget.select()}
                  />
                </label>
              )}
            </>
          ) : (
            <p className={styles.empty}>
              Choose a prompt and run cleanup to see how the same text changes.
            </p>
          )}
        </section>
      </div>
      <p className={styles.status} role="status" aria-live="polite">
        {busy
          ? state.request.phase === 'connecting'
            ? 'Connecting to the model…'
            : 'Cleaning up the transcript…'
          : message}
      </p>
      {!!state.segments.length && (
        <div className={styles.clear}>
          {confirmClear ? (
            <>
              <span>Clear this dictation and its result?</span>
              <button type="button" disabled={listening || captureBusy || busy} onClick={clear}>
                Clear dictation
              </button>
              <button type="button" onClick={() => setConfirmClear(false)}>
                Keep dictation
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={listening || captureBusy || busy}
              onClick={() => setConfirmClear(true)}
            >
              New dictation
            </button>
          )}
        </div>
      )}
    </section>
  );
};
