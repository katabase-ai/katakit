import { createRoot } from 'react-dom/client';
import { WordRushRequestError, type WordRushConnection } from './wordRushModel';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { createMicrophoneTranscriber } from '@katakit/transcription/browser';
import type { TranscriptionState } from '@katakit/transcription';
import { WordRushHostedView } from './WordRushDemo';
import { createWordRushDemo } from './createWordRushDemo';
import { MicrophoneIndicator } from './ui/CaptureControls';
import { DemoPageWrapper } from './ui/DemoPageWrapper';
import { useWordRushRound } from './useWordRushRound';
import './standalone.css';

type Capture = {
  runtime: ReturnType<typeof createWordRushDemo>;
  helper?: ReturnType<typeof createMicrophoneTranscriber>;
  phase: TranscriptionState['phase'];
  disposal?: Promise<void>;
};

/** Standalone capture is owned here; the gallery provides its single shared microphone. */
const App = ({ connect }: Pick<ComponentProps<typeof WordRushHostedView>, 'connect'>) => {
  const [runtime, setRuntime] = useState<Capture['runtime']>();
  const [input, setInput] = useState<TranscriptionState>({ phase: 'idle' });
  const [level, setLevel] = useState(0);
  const owner = useRef<Capture>(undefined);
  useEffect(() => {
    const current: Capture = { runtime: createWordRushDemo(), phase: 'idle' };
    owner.current = current;
    setRuntime(current.runtime);
    return () => {
      owner.current = undefined;
      void (async () => {
        try {
          await current.disposal;
          await current.helper?.dispose();
        } finally {
          current.runtime.close();
        }
      })();
    };
  }, []);
  const stopListening = useCallback(async () => {
    const current = owner.current;
    if (!current) return;
    await current.disposal;
    if (current.helper && ['loading', 'starting'].includes(current.phase)) {
      const helper = current.helper;
      current.helper = undefined;
      current.phase = 'idle';
      setInput({ phase: 'idle' });
      current.disposal = helper.dispose();
      await current.disposal;
    } else await current.helper?.stop();
  }, []);
  const startListening = useCallback(
    async (signal: AbortSignal) => {
      const current = owner.current;
      if (!current) return false;
      await current.disposal;
      signal.throwIfAborted();
      if (!current.helper) {
        const helper = createMicrophoneTranscriber({
          onState: state => {
            if (owner.current === current && current.helper === helper) {
              current.phase = state.phase;
              setInput(state);
            }
          },
          onLevel: next => {
            if (owner.current === current && current.helper === helper) setLevel(next);
          },
          onFinal: segment => {
            if (current.helper === helper) current.runtime.ingestSegment(segment);
          },
          onProvisional: text => {
            if (current.helper === helper) current.runtime.updateProvisional(text);
          },
          onStop: () => {
            if (current.helper === helper) current.runtime.flush();
          },
        });
        current.helper = helper;
      }
      const cancel = async () => {
        try {
          await stopListening();
        } catch {
          /* The host presents capture failures. */
        }
      };
      signal.addEventListener('abort', cancel, { once: true });
      try {
        await current.helper.start();
        return !signal.aborted && current.phase === 'running';
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    },
    [stopListening]
  );
  const isListening = useCallback(() => owner.current?.phase === 'running', []);
  if (!runtime) return <p role="status">Preparing game…</p>;
  return (
    <StandaloneWordRush
      runtime={runtime}
      input={input}
      level={level}
      startListening={startListening}
      isListening={isListening}
      stopListening={stopListening}
      connect={connect}
    />
  );
};

const StandaloneWordRush = ({
  runtime,
  input,
  level,
  startListening,
  isListening,
  stopListening,
  connect,
}: {
  runtime: ReturnType<typeof createWordRushDemo>;
  input: TranscriptionState;
  level: number;
  startListening: (signal: AbortSignal) => Promise<boolean>;
  isListening: () => boolean;
  stopListening: () => Promise<void>;
  connect?: ComponentProps<typeof WordRushHostedView>['connect'];
}) => {
  const setupMessage =
    input.phase === 'loading'
      ? `Downloading speech model…${input.progress === undefined ? '' : ` ${Math.round(input.progress * 100)}%`}`
      : 'Allow microphone access in your browser.';
  const round = useWordRushRound({
    runtime,
    listening: input.phase === 'running',
    startListening,
    isListening,
    stopListening,
    connect,
    setupMessage,
  });
  return (
    <DemoPageWrapper
      title="Word rush"
      description="Race the clock and collect spoken answers on a shared sticky-note board."
      controls={
        <div className="standalone-capture">
          <MicrophoneIndicator active={input.phase === 'running'} level={level} />
          <button
            type="button"
            className="standalone-capture-button"
            aria-disabled={round.action['aria-disabled']}
            disabled={round.action.disabled}
            onClick={round.action.onClick}
          >
            {round.action.label}
          </button>
          {round.status && (
            <span className="word-rush-setup-status" role="status">
              {round.status}
            </span>
          )}
        </div>
      }
    >
      <WordRushHostedView
        runtime={runtime}
        round={round}
        showIntroduction={false}
        connect={connect}
        controls={input.error && <p role="alert">{input.error.message}</p>}
      />
    </DemoPageWrapper>
  );
};

const endpoint = import.meta.env.VITE_WORD_RUSH_ENDPOINT;
const model = import.meta.env.VITE_WORD_RUSH_MODEL;
const credential = import.meta.env.VITE_WORD_RUSH_CREDENTIAL;
const decisionEndpoint = import.meta.env.VITE_WORD_RUSH_DECISION_ENDPOINT;
const decisionModel = import.meta.env.VITE_WORD_RUSH_DECISION_MODEL;
const decisionCredential = import.meta.env.VITE_WORD_RUSH_DECISION_CREDENTIAL;
const connect =
  endpoint && model && decisionEndpoint && decisionModel
    ? async ({ signal }: { signal: AbortSignal }): Promise<WordRushConnection> => {
        const request = async (
          url: string,
          token: string | undefined,
          { body, signal: requestSignal }: { body: string; signal: AbortSignal }
        ) => {
          const lifetime = AbortSignal.any([signal, requestSignal]);
          lifetime.throwIfAborted();
          const response = await fetch(url, {
            method: 'POST',
            signal: lifetime,
            credentials: 'omit',
            redirect: 'error',
            referrerPolicy: 'no-referrer',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body,
          });
          if (!response.ok)
            throw new WordRushRequestError(
              `Judging could not complete (${response.status}). Check the connection and try again.`
            );
          const result: unknown = await response.json();
          lifetime.throwIfAborted();
          return result;
        };
        return {
          model,
          maxBodyBytes: 16384,
          maxOutputTokens: 2048,
          requestCompletion: input => request(endpoint, credential, input),
          decisions: {
            model: decisionModel,
            maxQuestions: 16,
            requestDecision: input => request(decisionEndpoint, decisionCredential, input),
          },
        };
      }
    : undefined;

createRoot(document.getElementById('root')!).render(<App connect={connect} />);
