export const resolveTurnSilenceMs = (ms = 1400) => {
  if (!Number.isFinite(ms) || ms < 0) {
    throw new Error('turnSilenceMs must be a nonnegative number');
  }
  return ms;
};

/** Measure delivery silence per running session, independent of the audio clock. */
export const createTurnEndTimer = (turnSilenceMs: number, onTurnEnd: () => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    finish: () => {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      onTurnEnd();
    },
    reset: () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        onTurnEnd();
      }, turnSilenceMs);
    },
    cancel: () => {
      clearTimeout(timer);
      timer = undefined;
    },
  };
};
