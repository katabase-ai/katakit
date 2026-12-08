import { createRoot } from 'react-dom/client';
import { NotesRequestError } from './notesModel';
import { useEffect, useState, type ComponentProps } from 'react';
import {
  useMicrophoneLevel,
  useMicrophoneTranscriber,
  useMicrophoneTranscriberCallbacks,
} from '@katakit/transcription/react';
import { createNotesDemo } from './createNotesDemo';
import { NotesDemo } from './NotesDemo';
import { AudioCaptureControls } from './ui/AudioCaptureControls';
import { DemoPageWrapper } from './ui/DemoPageWrapper';
import './standalone.css';

/** Standalone capture stays here; the gallery supplies its own shared input owner. */
const App = ({ connect }: Pick<ComponentProps<typeof NotesDemo>, 'connect'>) => {
  const microphone = useMicrophoneTranscriber();
  const level = useMicrophoneLevel(microphone);
  const [runtime, setRuntime] = useState<ReturnType<typeof createNotesDemo>>();

  useEffect(() => {
    const demo = createNotesDemo();
    setRuntime(demo);
    return () => {
      demo.flush();
      demo.close();
    };
  }, []);

  useMicrophoneTranscriberCallbacks(microphone, {
    onTranscriptionSegment: runtime?.ingestSegment,
    onProvisionalTranscriptionSegment: runtime?.updateProvisional,
    onFlush: runtime?.flush,
  });

  if (!runtime) return <p role="status">Preparing demo…</p>;
  return (
    <DemoPageWrapper
      title="Structured notes"
      description="Talk through a plan. Notes take shape as you finish each thought."
      controls={
        <AudioCaptureControls
          input={microphone.state}
          active={microphone.listening}
          level={level}
          busy={microphone.busy}
          onToggle={() => void microphone.toggle()}
        />
      }
    >
      <NotesDemo
        runtime={runtime}
        connect={connect}
        listening={microphone.listening}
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
