import { createRoot } from 'react-dom/client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { moonshine, type MoonshineEvents } from '@katakit/transcription/adapters/moonshine';
import {
  useMicrophone,
  useMicrophoneLevel,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import { createCleanupDemo, type CleanupRuntime } from './createCleanupDemo';
import { CleanupDemo } from './CleanupDemo';
import { CleanupError, type CleanupConnect } from './cleanupModel';
import { AudioCaptureControls } from './ui/AudioCaptureControls';
import { DemoPageWrapper, StandaloneCapture } from './ui/DemoPageWrapper';
import './standalone.css';

/** Standalone owns its capture; gallery attaches the same demo to shared input instead. */
const App = ({ connect }: { connect?: CleanupConnect }) => {
  const microphone = useMicrophone();
  const [runtime, setRuntime] = useState<CleanupRuntime>();
  const [prepare, setPrepare] = useState(false);
  const [requesting, setRequesting] = useState(false);
  useEffect(() => {
    const demo = createCleanupDemo();
    setRuntime(demo);
    return demo.close;
  }, []);
  if (!runtime) return <p role="status">Preparing dictation…</p>;
  return (
    <DemoPageWrapper
      title="Transcript cleanup"
      description="Turn spoken text into something easier to share. Try different prompts and compare the result with what you said."
    >
      <CleanupDemo
        runtime={runtime}
        connect={connect}
        listening={microphone.enabled}
        captureBusy={requesting}
        showIntroduction={false}
        controls={
          <StandaloneCapture>
            {prepare ? (
              <DictationControls
                runtime={runtime}
                microphone={microphone}
                requesting={requesting}
                onRequesting={setRequesting}
              />
            ) : (
              <button
                type="button"
                className="standalone-capture-button"
                onClick={() => setPrepare(true)}
              >
                Prepare dictation
              </button>
            )}
          </StandaloneCapture>
        }
      />
    </DemoPageWrapper>
  );
};

const DictationControls = ({
  runtime,
  microphone,
  requesting,
  onRequesting,
}: {
  runtime: CleanupRuntime;
  microphone: ReturnType<typeof useMicrophone>;
  requesting: boolean;
  onRequesting: (requesting: boolean) => void;
}) => {
  const level = useMicrophoneLevel(microphone);
  const transcriber = useTranscriber({
    adapter: moonshine({ arch: 'small' }),
    input: microphone.stream,
    sampleRate: microphone.sampleRate,
  });
  const [error, setError] = useState('');
  const sourceId = useRef<string>(undefined);
  const listeners = useMemo(
    () => ({
      provisionalSegment: ({ text }: MoonshineEvents['provisionalSegment']) => {
        if (sourceId.current) runtime.updateProvisional(text);
      },
      segment: (segment: MoonshineEvents['segment']) => {
        if (sourceId.current)
          runtime.ingestSegment({
            ...segment,
            sourceId: sourceId.current,
            id: crypto.randomUUID(),
          });
      },
      error: ({ error }: MoonshineEvents['error']) => setError(error.message),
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
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : 'Could not open the microphone.');
    } finally {
      onRequesting(false);
    }
  };
  return (
    <>
      {transcriber.state.status !== 'active' ? (
        <span role="status">
          {transcriber.state.status === 'loading'
            ? `Loading speech model · ${Math.round(transcriber.state.progress * 100)}%`
            : 'Preparing speech recognition…'}
        </span>
      ) : requesting ? (
        <span role="status">Allow microphone access to start dictation.</span>
      ) : (
        <AudioCaptureControls
          state={microphone.enabled ? 'active' : 'inactive'}
          active={microphone.enabled}
          level={level}
          onEnable={start}
          onDisable={() => {
            sourceId.current = undefined;
            microphone.disable();
            runtime.flush();
          }}
        />
      )}
      {error && <span role="alert">{error}</span>}
    </>
  );
};

const endpoint = import.meta.env.VITE_CLEANUP_ENDPOINT;
const credential = import.meta.env.VITE_CLEANUP_CREDENTIAL;
// Browser-visible personal credentials are for the standalone local host only.
const connect: CleanupConnect | undefined =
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
            throw new CleanupError('The model request failed. Check your endpoint and allowance.');
          return response.json();
        },
      })
    : undefined;
createRoot(document.getElementById('root')!).render(<App connect={connect} />);
