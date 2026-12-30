import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useObservableLatest } from '@katakit/react';
import { skipReplay } from '@katakit/core';
import { of, startWith } from 'rxjs';
import { WordRushRequestError, type WordRushConnection } from './wordRushModel';
import type { WordRushSession } from './word-rush/session';
import type { RoundContent, JudgeStatus } from './word-rush/plugin';
import {
  WordRushReadiness,
  type WordRushCapture,
  type WordRushReadinessControls,
  type ReadyRound,
} from './WordRushReadiness';
import { WordRushView } from './word-rush/WordRushView';
import { JudgingErrorPanel } from './word-rush/JudgingErrorPanel';
import { Button } from './ui/controls';

export type RoundAction = {
  label: string;
  onClick: () => void;
  disabled: boolean;
  secondary: boolean;
  status?: string;
};
const emptyContent$ = of<RoundContent | null>(null);
const idleJudge$ = of<JudgeStatus>({ busy: false, connected: false, feedback: '' });

/** Application composition: admission, capture draining and a view of the current round. */
type WordRushDemoProps = {
  session: WordRushSession;
  capture: WordRushCapture;
  connect?: (input: { signal: AbortSignal }) => Promise<WordRushConnection>;
  renderAction?: (action: RoundAction) => ReactNode;
  /** Host-owned passive microphone presentation for the idle and finished transcript strip. */
  renderMicrophone?: ReactNode;
  /** Host-only settings such as a standalone speech model picker. */
  renderSettings?: ReactNode;
  /** A standalone host can frame the game with its own page introduction. */
  renderPage?: (game: ReactNode) => ReactNode;
  renderConnection?: (content: ReactNode) => ReactNode;
};

export const WordRushDemo = (props: WordRushDemoProps) => (
  <WordRushReadiness runtime={props.session} capture={props.capture} connect={props.connect}>
    {readiness =>
      readiness.ready ? (
        <MountedRound
          key={readiness.ready.key}
          {...props}
          ready={readiness.ready}
          readiness={readiness}
        />
      ) : (
        <WordRushApplication {...props} readiness={readiness} />
      )
    }
  </WordRushReadiness>
);

/** A keyed mount opens one round. The session retains it until final capture drain or replacement. */
const MountedRound = ({
  ready,
  ...props
}: WordRushDemoProps & {
  ready: ReadyRound;
  readiness: WordRushReadinessControls;
}) => {
  const { session, capture } = props;
  const mounted = useRef(false);
  useEffect(() => {
    // Strict Mode can replay this effect; a completed round must not restart on effect replay.
    if (mounted.current || ready.signal.aborted) return;
    mounted.current = true;
    try {
      if (capture.isListening && !capture.isListening())
        throw new WordRushRequestError('The microphone stopped during setup. Try again.');
      if (!session.begin())
        throw (
          session.service$.get().failure ?? new WordRushRequestError('The round could not start.')
        );
    } catch (error) {
      ready.reject(
        error instanceof WordRushRequestError
          ? error
          : new WordRushRequestError('The round could not start. Try again.')
      );
    }
    // Unmount releases the view, not the input sink. Its host closes the session after drain.
  }, [session, ready, capture]);
  return <WordRushApplication {...props} />;
};

const WordRushApplication = ({
  session,
  capture,
  connect,
  renderAction,
  renderMicrophone,
  renderSettings,
  renderPage,
  renderConnection = value => value,
  readiness: setup,
}: WordRushDemoProps & { readiness: WordRushReadinessControls }) => {
  const round = useObservableLatest(session.round$);
  const settings = useObservableLatest(session.settings$);
  const service = useObservableLatest(session.service$);
  const game = useObservableLatest(round?.content$ ?? emptyContent$);
  const judge = useObservableLatest(round?.judge$ ?? idleJudge$);
  const [draining, setDraining] = useState(false);
  const stop = useRef(capture.stop);
  stop.current = capture.stop;
  useEffect(() => {
    if (!round) return;
    let mounted = true;
    let stopping = false;
    // Replayed historical phases must never stop a newly acquired microphone.
    const subscription = round.content$
      .pipe(skipReplay(), startWith(round.content$.get()))
      .subscribe(content => {
        if (content?.phase !== 'finishing' || stopping) return;
        stopping = true;
        setDraining(true);
        void (async () => {
          try {
            await stop.current();
          } catch {
            /* Capture errors are presented by the host. */
          } finally {
            round.game.sealInput();
            if (mounted) setDraining(false);
          }
        })();
      });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [round]);

  const active = game?.phase === 'running' || game?.phase === 'finishing';
  const finishing = draining || game?.phase === 'finishing';
  const action: RoundAction = {
    label: finishing
      ? 'Finishing…'
      : active
        ? 'End round'
        : setup.step === 'cancelling'
          ? 'Cancelling…'
          : setup.step
            ? 'Cancel setup'
            : game
              ? 'Next round'
              : 'Start round',
    secondary: active || !!setup.step || finishing,
    disabled:
      finishing ||
      setup.step === 'cancelling' ||
      (!active &&
        !setup.step &&
        (judge.busy ||
          !!capture.disabled ||
          (!connect && !service.connected) ||
          !!(service.failure?.policy.terminal && !service.failure.policy.restart))),
    status:
      setup.step === 'judge'
        ? 'Connecting judge…'
        : setup.step === 'cancelling'
          ? 'Cancelling setup…'
          : setup.step === 'microphone'
            ? capture.state.phase === 'loading'
              ? `Downloading speech model…${capture.state.progress === undefined ? '' : ` ${Math.round(capture.state.progress * 100)}%`}`
              : 'Allow microphone access in your browser.'
            : undefined,
    onClick: () => {
      if (finishing || setup.step === 'cancelling') return;
      if (active) round?.game.finish();
      else if (setup.step) setup.cancel();
      else setup.start();
    },
  };
  const judgingFailure = judge.failure ?? service.failure;
  const connection = renderConnection(
    <section className="word-rush-connection" aria-label="Answer judging">
      {!connect && !service.connected && <p>Configure a judging connection to play.</p>}
      {setup.error && <p role="alert">{setup.error.message}</p>}
    </section>
  );
  const view = (
    <>
      {capture.state.error && <p role="alert">{capture.state.error.message}</p>}
      {capture.state.error?.code === 'microphone-permission-denied' && (
        <p>Allow Microphone in your browser’s site settings, then try Start round again.</p>
      )}
      <WordRushView
        round={round}
        settings={settings}
        locked={active || draining || !!setup.step}
        onConfigure={session.configure}
        connection={connection}
        settingsControls={renderSettings}
        microphone={renderMicrophone}
        action={
          renderAction ? (
            renderAction(action)
          ) : action.label === 'End round' || action.label === 'Finishing…' ? (
            <button
              type="button"
              className="word-rush-mic-stop"
              aria-label={action.label === 'End round' ? 'Stop round' : 'Finishing round'}
              title={action.label === 'End round' ? 'Stop round' : 'Finishing round'}
              disabled={action.disabled}
              onClick={action.onClick}
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <rect x="9" y="2" width="6" height="12" rx="3" />
                <path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8" />
              </svg>
            </button>
          ) : (
            <div className="word-rush-round-controls">
              <Button
                className="word-rush-primary"
                disabled={action.disabled}
                onClick={action.onClick}
              >
                {action.label}
              </Button>
              {action.status && <span role="status">{action.status}</span>}
            </div>
          )
        }
      />
      {judgingFailure && (
        <JudgingErrorPanel
          failure={judgingFailure}
          response={judge.failure ? round?.game.failedResponse() : undefined}
          onRetry={
            round &&
            judge.failure &&
            !judge.failure.policy.terminal &&
            !judge.failure.policy.restart
              ? round.game.retry
              : undefined
          }
        />
      )}
    </>
  );
  return renderPage ? renderPage(view) : view;
};
