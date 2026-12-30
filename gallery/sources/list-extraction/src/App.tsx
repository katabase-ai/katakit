import { createRoot } from 'react-dom/client';
import { ExtractionError, type ExtractionConnect } from './extractionModel';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import {
  defaultModel,
  TranscriptionModelPicker,
  type SpeechEvents,
  type TranscriptionModel,
} from './ui/TranscriptionModel';
import {
  useMicrophone,
  useMicrophoneLevel,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import { createListExtractionDemo, type ListExtractionRuntime } from './createListExtractionDemo';
import { ListExtractionDemo } from './ListExtractionDemo';
import { AudioCaptureControls } from './ui/AudioCaptureControls';
import { DemoPageWrapper, StandaloneCapture } from './ui/DemoPageWrapper';
import './standalone.css';

/** Standalone input ownership; gallery embeds supply their own shared capture controls. */
const App = ({ connect }: Pick<ComponentProps<typeof ListExtractionDemo>, 'connect'>) => {
  const microphone = useMicrophone();
  const [runtime, setRuntime] = useState<ListExtractionRuntime>();
  const [prepareSpeech, setPrepareSpeech] = useState(false);
  const [model, setModel] = useState<TranscriptionModel>(defaultModel);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    const demo = createListExtractionDemo();
    setRuntime(demo);
    return demo.close;
  }, []);

  if (!runtime) return <p role="status">Preparing dictation…</p>;
  return (
    <DemoPageWrapper
      title="List extraction"
      description="Tell it what to keep. Speak freely and collect selective lists."
    >
      <ListExtractionDemo
        runtime={runtime}
        connect={connect}
        listening={microphone.enabled}
        captureBusy={requesting}
        controls={
          <StandaloneCapture>
            {prepareSpeech ? (
              <DictationControls
                key={model.id}
                model={model}
                runtime={runtime}
                microphone={microphone}
                requesting={requesting}
                onRequesting={setRequesting}
              />
            ) : (
              <button
                type="button"
                className="standalone-capture-button"
                onClick={() => setPrepareSpeech(true)}
              >
                Prepare dictation
              </button>
            )}
            <TranscriptionModelPicker
              model={model}
              disabled={requesting || microphone.enabled}
              onChange={next => {
                runtime.completeTurn();
                setModel(next);
              }}
            />
          </StandaloneCapture>
        }
        showIntroduction={false}
      />
    </DemoPageWrapper>
  );
};

const DictationControls = ({
  model,
  runtime,
  microphone,
  requesting,
  onRequesting,
}: {
  model: TranscriptionModel;
  runtime: ListExtractionRuntime;
  microphone: ReturnType<typeof useMicrophone>;
  requesting: boolean;
  onRequesting: (requesting: boolean) => void;
}) => {
  const level = useMicrophoneLevel(microphone);
  const transcriber = useTranscriber({
    adapter: model.adapter(),
    input: microphone,
    sampleRate: microphone.sampleRate,
  });
  const [error, setError] = useState('');
  const sourceId = useRef<string>(undefined);
  const listeners = useMemo(
    () => ({
      provisionalSegment: ({ text }: SpeechEvents['provisionalSegment']) => {
        if (sourceId.current) runtime.updateProvisional(text);
      },
      segment: (segment: SpeechEvents['segment']) => {
        if (sourceId.current)
          runtime.ingestSegment({
            ...segment,
            sourceId: sourceId.current,
            id: crypto.randomUUID(),
          });
      },
      turnEnd: runtime.completeTurn,
      error: ({ error }: SpeechEvents['error']) => setError(error.message),
    }),
    [runtime]
  );
  useTranscriberListeners(transcriber, listeners);

  const start = async () => {
    setError('');
    onRequesting(true);
    try {
      await microphone.enable();
      sourceId.current = crypto.randomUUID();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not open the microphone.');
    } finally {
      onRequesting(false);
    }
  };
  return (
    <>
      <AudioCaptureControls
        state={transcriber.state}
        requesting={requesting}
        active={microphone.enabled}
        level={level}
        onEnable={start}
        onDisable={() => {
          sourceId.current = undefined;
          microphone.disable();
          runtime.updateProvisional('');
        }}
      />
      {error && <span role="alert">{error}</span>}
    </>
  );
};

const endpoint = import.meta.env.VITE_EXTRACTION_ENDPOINT;
const credential = import.meta.env.VITE_EXTRACTION_CREDENTIAL;
// A local example transport. Public hosts supply admission and transport through connect.
const connect: ExtractionConnect | undefined =
  endpoint && credential
    ? async () => ({
        model: 'z-ai/glm-5.3',
        maxBodyBytes: 16384,
        maxOutputTokens: 2048,
        requestCompletion: async ({ body, signal }) => {
          const response = await fetch(endpoint, {
            method: 'POST',
            signal,
            credentials: 'omit',
            redirect: 'error',
            referrerPolicy: 'no-referrer',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${credential}` },
            body,
          });
          if (!response.ok)
            throw new ExtractionError(
              'The model request failed. Check your endpoint and allowance.'
            );
          return response.json();
        },
      })
    : undefined;
createRoot(document.getElementById('root')!).render(<App connect={connect} />);
