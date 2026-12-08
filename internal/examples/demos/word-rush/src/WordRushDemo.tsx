import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useObservableLatest } from '@katakit/react';
import { of } from 'rxjs';
import type { WordRushConnection } from './wordRushModel';
import type { WordRushSession } from './word-rush/session';
import type { RoundContent, JudgeStatus } from './word-rush/plugin';
import { useRoundSetup, type WordRushCapture } from './useRoundSetup';
import { WordRushView } from './word-rush/WordRushView';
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
export const WordRushDemo = ({
  session,
  capture,
  connect,
  renderAction,
  renderConnection = value => value,
}: {
  session: WordRushSession;
  capture: WordRushCapture;
  connect?: (input: { signal: AbortSignal }) => Promise<WordRushConnection>;
  renderAction?: (action: RoundAction) => ReactNode;
  renderConnection?: (content: ReactNode) => ReactNode;
}) => {
  const round = useObservableLatest(session.round$);
  const settings = useObservableLatest(session.settings$);
  const service = useObservableLatest(session.service$);
  const game = useObservableLatest(round?.content$ ?? emptyContent$);
  const judge = useObservableLatest(round?.judge$ ?? idleJudge$);
  const setup = useRoundSetup({ runtime: session, capture, connect });
  const [draining, setDraining] = useState(false);
  const stop = useRef(capture.stop);
  stop.current = capture.stop;
  useEffect(() => {
    if (!round) return;
    let mounted = true;
    let stopping = false;
    const subscription = round.content$.subscribe(content => {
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
  const failure = setup.error ?? service.failure ?? judge.failure;
  const connection = renderConnection(
    <section className="word-rush-connection" aria-label="Answer judging">
      {service.connected && !failure && <p role="status">Judge connected.</p>}
      {!connect && !service.connected && <p>Configure a judging connection to play.</p>}
      {failure && <p role="alert">{failure.message}</p>}
      {judge.failure && !judge.failure.policy.terminal && !judge.failure.policy.restart && (
        <Button onClick={() => round?.game.retry()}>Retry judging</Button>
      )}
      {(judge.failure?.policy.restart || service.failure?.policy.restart) && (
        <p>Start a new round to reconnect the judge.</p>
      )}
    </section>
  );
  return (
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
        action={
          renderAction ? (
            renderAction(action)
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
    </>
  );
};
