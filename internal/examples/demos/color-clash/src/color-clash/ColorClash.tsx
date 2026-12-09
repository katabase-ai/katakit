import { use, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useColorClashKatakit } from './useColorClashKatakit';
import './style.css';
import { useObservable, useObservableLatest } from '@katakit/react';
import { MicrophoneTranscriberContext } from '@katakit/transcription/react';

/** The host owns microphone/model setup; this view starts its clock only once capture is running. */
export const ColorClash = ({
  renderAction,
  onPlayAgain,
}: {
  renderAction?: (action: {
    label: string;
    disabled?: boolean;
    secondary?: boolean;
    onClick: () => void;
  }) => ReactNode;
  onPlayAgain: () => void;
}) => {
  const microphone = use(MicrophoneTranscriberContext);
  if (!microphone) throw new Error('MicrophoneTranscriberContext not found');

  const play = async () => {
    try {
      await microphone.toggle();
    } catch {}
  };

  const actionButton =
    renderAction ??
    ((action: { label: string; disabled?: boolean; onClick: () => void }) => (
      <button
        type="button"
        className="color-clash-play"
        disabled={action.disabled}
        onClick={action.onClick}
      >
        {action.label}
      </button>
    ));

  return (
    <section className="color-clash" aria-label="Color clash game">
      {microphone.state.phase === 'running' ? (
        <AliveGame actionButton={actionButton} play={onPlayAgain} />
      ) : (
        <Menu actionButton={actionButton} play={play} />
      )}
    </section>
  );
};

const Menu = ({
  actionButton,
  play,
}: {
  actionButton: (action: {
    label: string;
    disabled?: boolean;
    secondary?: boolean;
    onClick: () => void;
  }) => ReactNode;
  play: () => Promise<void>;
}) => {
  return (
    <div className="color-clash-stage">
      <div className="color-clash-message">
        <h3>Color clash</h3>
        <p>
          Say the <strong>ink color</strong>, not the word. You have 20 seconds.
        </p>
        <MicMenu buttonLabel="Play" play={play} actionButton={actionButton} />
      </div>
    </div>
  );
};

const MicMenu = ({
  buttonLabel,
  play,
  actionButton,
}: {
  buttonLabel: string;
  play: () => void;
  actionButton: (props: {
    label: string;
    secondary?: boolean;
    disabled?: boolean;
    onClick: () => void;
  }) => ReactNode;
}) => {
  const microphone = use(MicrophoneTranscriberContext);
  if (!microphone) throw new Error('MicrophoneTranscriberContext not found');

  const preparing = microphone.state.phase === 'loading' || microphone.state.phase === 'starting';

  const permissionDenied = microphone.state.error?.code === 'microphone-permission-denied';

  return (
    <>
      {preparing ? (
        <>
          <p role="status">
            {microphone.state.phase === 'loading'
              ? `Loading speech model${microphone.state.progress === undefined ? '…' : ` · ${Math.round(microphone.state.progress * 100)}%`}`
              : 'Allow microphone access to play…'}
          </p>
        </>
      ) : (
        <>
          {permissionDenied ? (
            <div className="color-clash-permission" role="alert">
              <strong>Microphone access needed</strong>
              <p>Color clash listens for the colors you say. Allow microphone access to play.</p>
              <p>If your browser has blocked this site, allow Microphone in site settings first.</p>
            </div>
          ) : microphone.state.error?.message ? (
            <p className="color-clash-error" role="alert">
              {microphone.state.error?.message}
            </p>
          ) : undefined}
          {actionButton({
            label: permissionDenied
              ? 'Try microphone again'
              : microphone.state.error?.message
                ? 'Try again'
                : buttonLabel,
            onClick: () => void play(),
          })}
          {permissionDenied && (
            <details className="color-clash-permission-help">
              <summary>How to enable it</summary>
              <ol>
                <li>Open this site's permissions beside your browser's address bar.</li>
                <li>Set Microphone to Allow, or reset the blocked permission.</li>
                <li>Return here and choose Try microphone again.</li>
              </ol>
              <p>
                Still blocked? Check that your computer's privacy settings allow your browser to use
                the microphone.
              </p>
            </details>
          )}
        </>
      )}
    </>
  );
};

const AliveGame = ({
  play,
  actionButton,
}: {
  play: () => void;
  actionButton: (props: { label: string; secondary?: boolean; onClick: () => void }) => ReactNode;
}) => {
  const colorClashKatakit = useColorClashKatakit();

  if (!colorClashKatakit) return null;

  return (
    <InitedGame colorClashKatakit={colorClashKatakit} play={play} actionButton={actionButton} />
  );
};

const InitedGame = ({
  colorClashKatakit,
  play,
  actionButton,
}: {
  colorClashKatakit: NonNullable<ReturnType<typeof useColorClashKatakit>>;
  play: () => void;
  actionButton: (props: { label: string; secondary?: boolean; onClick: () => void }) => ReactNode;
}) => {
  const game = useObservableLatest(colorClashKatakit.game$);
  if (!game) return null;

  return (
    <>
      <Header colorClashKatakit={colorClashKatakit} />
      <div className="color-clash-stage">
        {game.phase === 'playing' ? (
          <>
            <span className="color-clash-prompt">Say the ink color</span>
            {game.previousTarget && (
              <div
                key={`pop-${game.previousTarget.sequence}`}
                className="color-clash-position"
                style={{ left: `${game.previousTarget.left}%`, top: `${game.previousTarget.top}%` }}
                aria-hidden="true"
              >
                <span className="color-clash-pop" data-ink={game.previousTarget.ink}>
                  +1
                </span>
              </div>
            )}
            <div
              key={game.target.sequence}
              className="color-clash-position"
              style={{ left: `${game.target.left}%`, top: `${game.target.top}%` }}
            >
              <div
                key={game.currentWordMistakeCount}
                className={
                  game.currentWordMistakeCount
                    ? 'color-clash-target color-clash-mistake'
                    : 'color-clash-target'
                }
                data-ink={game.target.ink}
                aria-label={`${game.target.word}, written in ${game.target.ink}`}
              >
                {game.target.word}
              </div>
            </div>
          </>
        ) : (
          <div className="color-clash-message">
            <h3>Time’s up</h3>
            <MicMenu buttonLabel="Play Again" play={play} actionButton={actionButton} />
          </div>
        )}
      </div>
      <Transcript colorClashKatakit={colorClashKatakit} />
    </>
  );
};

const Header = ({
  colorClashKatakit,
}: {
  colorClashKatakit: NonNullable<ReturnType<typeof useColorClashKatakit>>;
}) => {
  const game = useObservableLatest(colorClashKatakit.game$);

  if (!game) return null;

  return (
    <>
      <header className="color-clash-hud">
        <div>
          <span>Time</span>
          <strong>{Math.ceil(colorClashKatakit.remainingTime! / 1000)}s</strong>
        </div>
        <div className="color-clash-score">
          <span>Score</span>
          <strong aria-live="polite">{game.score}</strong>
        </div>
      </header>
      <div className="color-clash-clock" aria-hidden="true">
        <div style={{ width: `${colorClashKatakit.remainingTime! / 200}%` }} />
      </div>
    </>
  );
};

const Transcript = ({
  colorClashKatakit,
}: {
  colorClashKatakit: NonNullable<ReturnType<typeof useColorClashKatakit>>;
}) => {
  const transcriptRef = useRef<HTMLDivElement>(null);

  const segments = useObservable(colorClashKatakit.transcriptionSegments$);
  const provisionalTranscriptionSegment = useObservableLatest(
    colorClashKatakit.provisionalTranscriptionSegment$
  );

  const transcript = segments.map(u => u.text).join(' ');

  useLayoutEffect(() => {
    if (transcriptRef.current) transcriptRef.current.scrollLeft = transcriptRef.current.scrollWidth;
  }, [transcript]);

  return (
    <div
      ref={transcriptRef}
      className="color-clash-transcript"
      role="log"
      aria-label="Live transcript"
      aria-live="off"
    >
      {transcript ? (
        <>
          <span>{transcript} </span>
          {provisionalTranscriptionSegment && (
            <span className="color-clash-provisional">{provisionalTranscriptionSegment.text}</span>
          )}
        </>
      ) : undefined}
    </div>
  );
};
