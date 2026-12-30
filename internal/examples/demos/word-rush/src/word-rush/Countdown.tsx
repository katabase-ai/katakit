import { useEffect, useState } from 'react';
import type { RoundContent } from './plugin';

/** Display-only time. Expiry and its event are owned by the game plugin. */
export const Countdown = ({
  game,
  seconds,
}: {
  game: RoundContent | null;
  seconds: number | null;
}) => {
  const [, tick] = useState(0);
  useEffect(() => {
    if (game?.phase !== 'running' || game.deadline === null) return;
    const timer = setInterval(() => tick(value => value + 1), 200);
    return () => clearInterval(timer);
  }, [game?.phase, game?.deadline]);
  const remainingMs =
    game?.deadline != null
      ? Math.max(0, game.deadline - (game.endedAt ?? Date.now()))
      : seconds === null
        ? null
        : seconds * 1000;
  const remaining = remainingMs === null ? null : Math.ceil(remainingMs / 1000);
  return (
    <>
      <div
        className="word-rush-clock"
        data-urgent={game?.phase === 'running' && remaining !== null && remaining <= 10}
      >
        <span>Time</span>
        <output aria-label={remaining === null ? 'Unlimited round' : 'Time remaining'} role="timer">
          {remaining === null ? 'Unlimited' : `${remaining}s`}
        </output>
      </div>
      {remainingMs !== null && game?.seconds != null && (
        <div className="word-rush-time-bar" aria-hidden="true">
          <div
            style={{ width: `${Math.min(100, (remainingMs / (game.seconds * 1000)) * 100)}%` }}
          />
        </div>
      )}
    </>
  );
};
