import { useEffect, useRef, useState } from 'react';
import { useObservableLatest } from '@katakit/react';
import { drawChallenge } from './challenges';
import type { createWordRushDemo } from './createWordRushDemo';
import type { WordRushConnection } from './wordRushModel';
import { useRoundSetup } from './useRoundSetup';

export type RoundAction = {
  label: string;
  onClick: () => void;
  disabled: boolean;
  secondary: boolean;
  'aria-disabled'?: boolean;
};

type RoundOptions = {
  runtime: ReturnType<typeof createWordRushDemo>;
  listening?: boolean;
  startListening?: (signal: AbortSignal) => Promise<boolean>;
  isListening?: () => boolean;
  stopListening?: () => Promise<unknown>;
  connect?: (input: { signal: AbortSignal }) => Promise<WordRushConnection>;
  captureDisabled?: boolean;
  setupMessage?: string;
};

/** One owner for round setup and actions, whether the host puts controls in its header or in the game. */
export const useWordRushRound = ({
  runtime,
  listening = false,
  startListening,
  isListening,
  stopListening,
  connect,
  captureDisabled = false,
  setupMessage,
}: RoundOptions) => {
  const state = useObservableLatest(runtime.state$);
  const [category, setCategory] = useState('');
  const setup = useRoundSetup({
    runtime,
    connect,
    listening,
    startListening,
    isListening,
    stopListening,
  });
  const stopping = useRef('');
  const active = state.phase === 'running' || state.phase === 'finishing';

  useEffect(() => {
    if (state.phase !== 'finishing' || stopping.current === state.roundId) return;
    stopping.current = state.roundId;
    void (async () => {
      try {
        await stopListening?.();
      } catch {
        /* The input host owns microphone error reporting. */
      } finally {
        if (runtime.state$.value.roundId === state.roundId) runtime.flush();
      }
    })();
  }, [state.phase, state.roundId, runtime, stopListening]);

  const prepareRound = (categoryId = category, seconds = state.seconds) => {
    runtime.configure({ challengeId: drawChallenge(categoryId, state.challengeId).id, seconds });
  };
  const action: RoundAction = {
    label:
      state.phase === 'finishing'
        ? 'Finishing…'
        : active
          ? 'End round'
          : setup.step === 'cancelling'
            ? 'Cancelling…'
            : setup.step
              ? 'Cancel setup'
              : state.phase === 'finished'
                ? 'Next round'
                : 'Start round',
    secondary: active || !!setup.step,
    'aria-disabled': state.phase === 'finishing' || setup.step === 'cancelling' || undefined,
    disabled:
      (state.phase === 'finished' && state.busy) ||
      (!active &&
        !setup.step &&
        (captureDisabled ||
          (!startListening && !listening) ||
          (!connect && !state.connected) ||
          !!(state.failure?.policy.terminal && !state.failure.policy.restart))),
    onClick: () => {
      if (state.phase === 'finishing' || setup.step === 'cancelling') return;
      if (active) runtime.finish();
      else if (setup.step) setup.cancel();
      else
        setup.start(() => {
          if (state.phase === 'finished') prepareRound();
        });
    },
  };
  const status = setup.step
    ? setup.step === 'judge'
      ? 'Connecting judge…'
      : setup.step === 'cancelling'
        ? 'Cancelling setup…'
        : (setupMessage ?? 'Preparing microphone…')
    : undefined;

  return {
    state,
    category,
    setCategory,
    prepareRound,
    setupError: setup.error,
    setupStep: setup.step,
    action,
    status,
  };
};

export type WordRushRound = ReturnType<typeof useWordRushRound>;
