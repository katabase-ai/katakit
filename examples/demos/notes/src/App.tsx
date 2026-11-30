import { createRoot } from 'react-dom/client';
import { NotesRequestError } from './notesModel';
import { useEffect, useState, type ComponentProps } from 'react';
import {
  useMicrophoneTranscriber,
  useMicrophoneTranscriberCallbacks,
} from '@katakit/transcription/react';
import { createNotesDemo } from './createNotesDemo';
import { NotesDemo } from './NotesDemo';

/** Standalone capture stays here; the gallery supplies its own shared input owner. */
export const App = ({ connect }: Pick<ComponentProps<typeof NotesDemo>, 'connect'>) => {
  const microphone = useMicrophoneTranscriber();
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
    onUtterance: runtime?.ingestSegment,
    onProvisionalUtterance: runtime?.updateProvisional,
    onFlush: runtime?.flush,
  });

  if (!runtime) return <p role="status">Preparing demo…</p>;
  return (
    <NotesDemo
      runtime={runtime}
      connect={connect}
      listening={microphone.listening}
      controls={
        <div className="structured-notes-controls">
          <button type="button" onClick={() => void microphone.toggle()} disabled={microphone.busy}>
            {microphone.listening ? 'Stop listening' : 'Start listening'}
          </button>
          <span role="status">{microphone.state.error?.message ?? microphone.state.phase}</span>
        </div>
      }
    />
  );
};

/** Mount the independently downloaded demo with its local model transport. */
export const mountApp = (container: HTMLElement) => {
  createRoot(container).render(
    <main
      style={{ maxWidth: 1000, margin: '2rem auto', padding: '0 1rem', fontFamily: 'system-ui' }}
    >
      <App
        connect={async () => ({
          model: 'z-ai/glm-5.3',
          maxBodyBytes: 16_384,
          maxOutputTokens: 1024,
          requestCompletion: async ({ body, signal }) => {
            const endpoint = import.meta.env.VITE_NOTES_ENDPOINT;
            const credential = import.meta.env.VITE_NOTES_CREDENTIAL;
            if (!endpoint || !credential)
              throw new NotesRequestError(
                'Configure a local model endpoint and credential as described in the README.'
              );
            const response = await fetch(endpoint, {
              method: 'POST',
              signal,
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${credential}`,
              },
              body,
            });
            if (!response.ok)
              throw new NotesRequestError(
                'The model request failed. Check your endpoint and allowance.'
              );
            return await response.json();
          },
        })}
      />
    </main>
  );
};
