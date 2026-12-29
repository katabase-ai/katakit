import { createRoot } from 'react-dom/client';
import { WordRushRequestError, type WordRushConnection } from './wordRushModel';
import { useEffect, useState, type ComponentProps } from 'react';
import {
  defaultModel,
  ModelStatus,
  TranscriptionModelPicker,
  type TranscriptionModel,
} from './ui/TranscriptionModel';
import {
  useMicrophone,
  useMicrophoneLevel,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import { WordRushDemo } from './WordRushDemo';
import { createWordRushSession, type WordRushSession } from './word-rush/session';
import { MicrophoneIndicator } from './ui/MicrophoneIndicator';
import { DemoPageWrapper } from './ui/DemoPageWrapper';
import './standalone.css';

const App = ({ connect }: Pick<ComponentProps<typeof WordRushDemo>, 'connect'>) => {
  const [session, setSession] = useState<WordRushSession>();
  useEffect(() => {
    const visit = createWordRushSession();
    setSession(visit);
    return visit.close;
  }, []);
  return session ? <StandaloneGame session={session} connect={connect} /> : null;
};

const StandaloneGame = ({
  session,
  connect,
}: Pick<ComponentProps<typeof WordRushDemo>, 'session' | 'connect'>) => {
  const microphone = useMicrophone();
  const [model, setModel] = useState<TranscriptionModel>(defaultModel);
  const level = useMicrophoneLevel(microphone);
  const transcriber = useTranscriber({
    adapter: model.adapter(),
    input: microphone,
    sampleRate: microphone.sampleRate,
  });
  const [speechError, setSpeechError] = useState('');
  useTranscriberListeners(transcriber, {
    turnEnd: session.completeTurn,
    provisionalSegment: ({ text }) => session.updateProvisional(text),
    segment: segment =>
      session.ingestSegment({ ...segment, sourceId: 'microphone', id: crypto.randomUUID() }),
    error: ({ error }) => setSpeechError(error.message),
  });
  const [captureRequested, setCaptureRequested] = useState(false);
  useEffect(() => {
    // Permission may arrive after the player cancels setup.
    if (!captureRequested && microphone.enabled) microphone.disable();
  }, [captureRequested, microphone]);
  const loading = transcriber.state.status !== 'active';
  return (
    <WordRushDemo
      session={session}
      capture={{
        state: { phase: microphone.enabled ? 'running' : 'idle' },
        disabled: loading,
        start: async signal => {
          setCaptureRequested(true);
          await microphone.enable();
          return !signal.aborted;
        },
        stop: () => setCaptureRequested(false),
      }}
      connect={connect}
      renderSettings={
        <TranscriptionModelPicker
          model={model}
          disabled={captureRequested || microphone.enabled}
          onChange={next => {
            session.completeTurn();
            setSpeechError('');
            setModel(next);
          }}
        />
      }
      renderMicrophone={<MicrophoneIndicator active={false} size="small" />}
      renderAction={action => (
        <div className="standalone-round-controls">
          <div className="standalone-capture">
            {action.label === 'End round' || action.label === 'Finishing…' ? (
              <button
                type="button"
                className="word-rush-mic-stop"
                aria-label={action.label === 'End round' ? 'Stop round' : 'Finishing round'}
                title={action.label === 'End round' ? 'Stop round' : 'Finishing round'}
                disabled={action.disabled}
                onClick={action.onClick}
              >
                <MicrophoneIndicator active={microphone.enabled} level={level} size="small" />
              </button>
            ) : (
              <button
                type="button"
                className="standalone-capture-button"
                disabled={action.disabled}
                onClick={action.onClick}
              >
                {action.label}
              </button>
            )}
            {action.status && <span role="status">{action.status}</span>}
            <ModelStatus state={transcriber.state} />
          </div>
        </div>
      )}
      renderPage={game => (
        <DemoPageWrapper
          title="Word rush"
          description="Race the clock and collect spoken answers on a shared sticky-note board."
        >
          {game}
          {speechError && <p role="alert">{speechError}</p>}
        </DemoPageWrapper>
      )}
    />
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
