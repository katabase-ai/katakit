import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useObservableLatest } from '@katakit/react';
import type { MoonshineEvents } from '@katakit/transcription/adapters/moonshine';
import { useTranscriberListeners, type useTranscriber } from '@katakit/transcription/react';
import { useColorClashKatakit } from './useColorClashKatakit';
import type { GameContent } from './plugin';
import './style.css';

type RoundProps = {
  transcriber: Pick<ReturnType<typeof useTranscriber<MoonshineEvents>>, 'emitter'>;
  onFinish?: () => void;
  onPlayAgain: () => void;
  renderAction?: (action: { label: string; onClick: () => void }) => ReactNode;
};

/** Mount after capture is available: starting the runtime starts its twenty-second deadline. */
export const ColorClash = (props: RoundProps) => {
  const runtime = useColorClashKatakit();
  return runtime && <Round {...props} runtime={runtime} />;
};

const Round = ({
  runtime,
  transcriber,
  onFinish,
  onPlayAgain,
  renderAction,
}: RoundProps & {
  runtime: NonNullable<ReturnType<typeof useColorClashKatakit>>;
}) => {
  const { game$, ingestion, transcript } = runtime;
  const game = useObservableLatest(game$);
  const listeners = useMemo(
    () => ({
      turnEnd: ingestion.completeTurn,
      segment: (segment: MoonshineEvents['segment']) => {
        if (game$.get()?.phase === 'playing') {
          ingestion.ingestTranscriptionSegment({
            ...segment,
            id: crypto.randomUUID(),
            speaker: 'microphone',
          });
        }
      },
      provisionalSegment: ({ text }: MoonshineEvents['provisionalSegment']) => {
        if (game$.get()?.phase === 'playing') {
          ingestion.updateProvisionalTranscriptionSegment({ text, speaker: 'microphone' });
        }
      },
    }),
    [game$, ingestion]
  );
  useTranscriberListeners(transcriber, listeners);

  useEffect(() => {
    if (game?.phase === 'finished') onFinish?.();
  }, [game?.phase, onFinish]);

  const segments = useObservableLatest(transcript.collectedTranscriptionSegments$);
  const provisional = useObservableLatest(transcript.provisionalTranscriptionSegment$);
  if (!game) return null;
  return (
    <>
      <Header score={game.score} deadline={game.phase === 'playing' ? game.deadline : undefined} />
      <div className="color-clash-stage">
        {game.phase === 'playing' ? (
          <TargetView game={game} />
        ) : (
          <div className="color-clash-message">
            <h3>Time’s up</h3>
            {renderAction ? (
              renderAction({ label: 'Play Again', onClick: onPlayAgain })
            ) : (
              <button type="button" className="color-clash-play" onClick={onPlayAgain}>
                Play Again
              </button>
            )}
          </div>
        )}
      </div>
      <Transcript
        text={segments.map(segment => segment.text).join(' ')}
        provisional={provisional?.text}
      />
    </>
  );
};

const TargetView = ({ game }: { game: Extract<GameContent, { phase: 'playing' }> }) => {
  return (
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
  );
};

const Header = ({ score, deadline }: { score: number; deadline?: number }) => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline === undefined) return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [deadline]);
  const remaining = deadline === undefined ? 0 : Math.max(0, deadline - now);
  return (
    <>
      <header className="color-clash-hud">
        <div>
          <span>Time</span>
          <strong>{Math.ceil(remaining / 1000)}s</strong>
        </div>
        <div className="color-clash-score">
          <span>Score</span>
          <strong aria-live="polite">{score}</strong>
        </div>
      </header>
      <div className="color-clash-clock" aria-hidden="true">
        <div style={{ width: `${remaining / 200}%` }} />
      </div>
    </>
  );
};

const Transcript = ({ text, provisional }: { text: string; provisional?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth;
  }, [text, provisional]);
  return (
    <div
      ref={ref}
      className="color-clash-transcript"
      role="log"
      aria-label="Live transcript"
      aria-live="off"
    >
      {text && <span>{text} </span>}
      {provisional && <span className="color-clash-provisional">{provisional}</span>}
    </div>
  );
};
