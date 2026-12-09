import { createRoot } from 'react-dom/client';
import { NotesRequestError } from './notesModel';
import { useEffect, useState, type ComponentProps } from 'react';
import type { TranscriptionState } from '@katakit/transcription';
import { createNotesCapture } from './createNotesCapture';
import { NotesDemo } from './NotesDemo';
import { AudioCaptureControls } from './ui/AudioCaptureControls';
import { DemoPageWrapper } from './ui/DemoPageWrapper';
import './standalone.css';

/** Standalone capture stays here; the gallery supplies its own shared input owner. */
const App = ({ connect }: Pick<ComponentProps<typeof NotesDemo>, 'connect'>) => {
  const [capture, setCapture] = useState<ReturnType<typeof createNotesCapture>>();
  const [input, setInput] = useState<TranscriptionState>({ phase: 'idle' });
  const [level, setLevel] = useState(0);

  useEffect(() => {
    let mounted = true;
    const owner = createNotesCapture({
      onState: next => {
        if (mounted) setInput(next);
      },
      onLevel: next => {
        if (mounted) setLevel(next);
      },
    });
    setInput({ phase: 'idle' });
    setLevel(0);
    setCapture(owner);
    return () => {
      mounted = false;
      void (async () => {
        try {
          await owner.close();
        } catch (error) {
          reportError(error);
        }
      })();
    };
  }, []);

  if (!capture) return <p role="status">Preparing demo…</p>;
  const listening = input.phase === 'running';
  return (
    <DemoPageWrapper
      title="Structured notes"
      description="Talk through a plan. Notes take shape as you finish each thought."
      controls={
        <AudioCaptureControls
          input={input}
          active={listening}
          level={level}
          busy={['loading', 'starting', 'stopping'].includes(input.phase)}
          onToggle={() => void capture.toggle()}
        />
      }
    >
      <NotesDemo
        runtime={capture.runtime}
        connect={connect}
        listening={listening}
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
