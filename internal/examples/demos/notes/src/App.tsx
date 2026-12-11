import { createRoot } from 'react-dom/client';
import { NotesRequestError } from './notesModel';
import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { moonshine, type MoonshineEvents } from '@katakit/transcription/adapters/moonshine';
import {
  useMicrophone,
  useMicrophoneLevel,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import { createNotesDemo } from './createNotesDemo';
import { NotesDemo } from './NotesDemo';
import { AudioCaptureControls } from './ui/AudioCaptureControls';
import { DemoPageWrapper } from './ui/DemoPageWrapper';
import './standalone.css';

/** Standalone capture stays here; the gallery supplies its own shared input owner. */
const App = ({ connect }: Pick<ComponentProps<typeof NotesDemo>, 'connect'>) => {
  const [runtime, setRuntime] = useState<ReturnType<typeof createNotesDemo>>();

  useEffect(() => {
    const demo = createNotesDemo();
    setRuntime(demo);
    return demo.close;
  }, []);

  if (!runtime) return <p role="status">Preparing demo…</p>;
  return <StandaloneNotes runtime={runtime} connect={connect} />;
};

const StandaloneNotes = ({
  runtime,
  connect,
}: Pick<ComponentProps<typeof NotesDemo>, 'runtime' | 'connect'>) => {
  const microphone = useMicrophone();
  const level = useMicrophoneLevel(microphone);
  const transcriber = useTranscriber({
    adapter: moonshine({ arch: 'small' }),
    input: microphone.stream,
    sampleRate: microphone.sampleRate,
  });
  const [error, setError] = useState('');
  const [requesting, setRequesting] = useState(false);
  const listeners = useMemo(
    () => ({
      provisionalSegment: ({ text }: MoonshineEvents['provisionalSegment']) =>
        runtime.updateProvisional(text),
      segment: (segment: MoonshineEvents['segment']) =>
        runtime.ingestSegment({ ...segment, sourceId: 'microphone', id: crypto.randomUUID() }),
      error: ({ error }: MoonshineEvents['error']) => setError(error.message),
    }),
    [runtime]
  );
  useTranscriberListeners(transcriber, listeners);

  const enable = async () => {
    setError('');
    setRequesting(true);
    try {
      await microphone.enable();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not open the microphone.');
    } finally {
      setRequesting(false);
    }
  };
  return (
    <DemoPageWrapper
      title="Structured notes"
      description="Talk through a plan. Notes take shape as you finish each thought."
      controls={
        transcriber.state.status !== 'active' ? (
          <span role="status">
            {transcriber.state.status === 'loading'
              ? `Loading speech model · ${Math.round(transcriber.state.progress * 100)}%`
              : 'Preparing speech recognition…'}
          </span>
        ) : requesting ? (
          <span role="status">Allow microphone access to start listening.</span>
        ) : (
          <AudioCaptureControls
            state={microphone.enabled ? 'active' : 'inactive'}
            active={microphone.enabled}
            level={level}
            onEnable={enable}
            onDisable={() => {
              microphone.disable();
              runtime.flush();
            }}
          />
        )
      }
    >
      {error && <p role="alert">{error}</p>}
      <NotesDemo
        runtime={runtime}
        connect={connect}
        listening={microphone.enabled}
        showIntroduction={false}
      />
    </DemoPageWrapper>
  );
};

const endpoint = import.meta.env.VITE_NOTES_ENDPOINT;
const credential = import.meta.env.VITE_NOTES_CREDENTIAL;
const connect: ComponentProps<typeof App>['connect'] =
  endpoint && credential
    ? async () => ({
        model: 'z-ai/glm-5.3',
        maxBodyBytes: 16_384,
        maxOutputTokens: 1024,
        requestCompletion: async ({ body, signal }) => {
          const response = await fetch(endpoint, {
            method: 'POST',
            signal,
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${credential}` },
            body,
          });
          if (!response.ok)
            throw new NotesRequestError(
              'The model request failed. Check your endpoint and allowance.'
            );
          return await response.json();
        },
      })
    : undefined;

createRoot(document.getElementById('root')!).render(<App connect={connect} />);
