import { useEffect, useRef, useState, type ReactNode } from 'react';
import { WordRushRequestError, type WordRushConnection } from './wordRushModel';
import type { WordRushSession } from './word-rush/session';

/** The host owns capture and exposes explicit, cancellable operations. */
export type WordRushCapture = {
  state: {
    phase: string;
    progress?: number;
    error?: { code?: string; message: string };
  };
  start: (signal: AbortSignal) => Promise<boolean>;
  stop: () => void | Promise<unknown>;
  isListening?: () => boolean;
  disabled?: boolean;
};

/** Stop waiting immediately on cancellation, even if a host ignores its signal. */
const untilAborted = async <T,>(work: Promise<T>, signal: AbortSignal): Promise<T> => {
  signal.throwIfAborted();
  let cancel!: () => void;
  const aborted = new Promise<never>((_resolve, reject) => {
    cancel = () => reject(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
  });
  try {
    return await Promise.race([work, aborted]);
  } finally {
    signal.removeEventListener('abort', cancel);
  }
};

/** Readiness authorizes one mount; it remains valid through capture drain and result display. */
export type ReadyRound = {
  key: number;
  signal: AbortSignal;
  reject: (error: WordRushRequestError) => void;
};

export type WordRushReadinessControls = {
  ready?: ReadyRound;
  step?: 'microphone' | 'judge' | 'cancelling';
  error?: WordRushRequestError;
  start: () => void;
  cancel: () => void;
};

/** Own host readiness for a visit. Ready children, rather than setup, mount the game runtime. */
export const WordRushReadiness = ({
  runtime,
  connect,
  capture,
  children,
}: {
  runtime: WordRushSession;
  connect?: (input: { signal: AbortSignal }) => Promise<WordRushConnection>;
  capture: WordRushCapture;
  children: (controls: WordRushReadinessControls) => ReactNode;
}) => {
  const [ready, setReady] = useState<ReadyRound>();
  const [step, setStep] = useState<'microphone' | 'judge' | 'cancelling'>();
  const [error, setError] = useState<WordRushRequestError>();
  const lifetime = useRef<AbortController>(undefined);
  const admission = useRef<AbortController>(undefined);
  const pending = useRef<AbortController>(undefined);
  const generation = useRef(0);

  useEffect(() => {
    const current = new AbortController();
    lifetime.current = current;
    setError(undefined);
    return () => {
      current.abort();
      lifetime.current = undefined;
      pending.current?.abort();
      admission.current?.abort();
      runtime.disconnect();
    };
  }, [runtime, connect]);

  const start = () => {
    const visit = lifetime.current;
    if (!visit || pending.current || runtime.round$.get()?.judge$.get().busy) return;
    const controller = new AbortController();
    pending.current = controller;
    setError(undefined);
    let microphoneRequested = false;
    let preparingMicrophone = true;
    let prepared = false;
    let admitted = false;
    void (async () => {
      try {
        setStep('microphone');
        microphoneRequested = true;
        const ready = await untilAborted(capture.start(controller.signal), controller.signal);
        if (!ready) throw new WordRushRequestError('The microphone could not start. Try again.');
        controller.signal.throwIfAborted();
        preparingMicrophone = false;
        const state = runtime.service$.get();
        if (!state.connected || state.failure?.policy.restart) {
          if (!connect) throw new WordRushRequestError('Answer judging is unavailable.');
          setStep('judge');
          admission.current?.abort();
          admission.current = new AbortController();
          const signal = AbortSignal.any([controller.signal, admission.current.signal]);
          const connection = await untilAborted(connect({ signal }), signal);
          signal.throwIfAborted();
          runtime.connect(connection);
          admitted = true;
        }
        controller.signal.throwIfAborted();
        if (visit.signal.aborted) return;
        if (capture.isListening && !capture.isListening())
          throw new WordRushRequestError('The microphone stopped during setup. Try again.');
        prepared = true;
        setReady({
          key: ++generation.current,
          signal: AbortSignal.any([controller.signal, visit.signal]),
          reject: error => {
            controller.abort();
            if (admitted) runtime.disconnect();
            setError(error);
            setStep('cancelling');
            void (async () => {
              try {
                await capture.stop();
              } catch {
                // The host presents capture cleanup failures.
              } finally {
                if (!visit.signal.aborted) setStep(undefined);
              }
            })();
          },
        });
      } catch (error_) {
        if (!controller.signal.aborted && !visit.signal.aborted)
          setError(
            error_ instanceof WordRushRequestError
              ? error_
              : new WordRushRequestError(
                  preparingMicrophone
                    ? 'The microphone could not start. Check its permissions and try again.'
                    : 'The judge could not connect. Start the round to try again.'
                )
          );
      } finally {
        if (!prepared) {
          controller.abort();
          // A connection admitted by this setup carries its cancellation signal.
          // Never reuse it after failed microphone verification or cancellation.
          if (admitted) runtime.disconnect();
        }
        if (!prepared && microphoneRequested) {
          try {
            await capture.stop();
          } catch {
            // The microphone host presents capture/cleanup failures.
          }
        }
        if (pending.current === controller) {
          pending.current = undefined;
          if (lifetime.current) setStep(undefined);
        }
      }
    })();
  };

  return children({
    ready,
    step,
    error,
    start,
    cancel: () => {
      setStep('cancelling');
      pending.current?.abort();
    },
  });
};
