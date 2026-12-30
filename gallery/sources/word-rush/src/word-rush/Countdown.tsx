import { useEffect, useState } from 'react';
import type { RoundContent } from './plugin';

const timeLabel = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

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
  const remaining =
    game?.deadline != null
      ? Math.max(0, Math.ceil((game.deadline - (game.endedAt ?? Date.now())) / 1000))
      : seconds;
  return (
    <div
      className="word-rush-clock"
      data-urgent={game?.phase === 'running' && remaining !== null && remaining <= 10}
    >
      <output aria-label={remaining === null ? 'Unlimited round' : 'Time remaining'} role="timer">
        {remaining === null ? 'Unlimited' : timeLabel(remaining)}
      </output>
    </div>
  );
};
