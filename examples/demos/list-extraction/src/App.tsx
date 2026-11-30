import { createRoot } from 'react-dom/client';
import { ExtractionError, type ExtractionConnect } from './extractionModel';
import { useEffect, useState, type ComponentProps } from 'react';
import {
  useMicrophoneTranscriber,
  useMicrophoneTranscriberCallbacks,
} from '@katakit/transcription/react';
import { createListExtractionDemo } from './createListExtractionDemo';
import { ListExtractionDemo } from './ListExtractionDemo';

/** Standalone input ownership; gallery embeds supply their own shared capture controls. */
export const App = ({ connect }: Pick<ComponentProps<typeof ListExtractionDemo>, 'connect'>) => {
  const microphone = useMicrophoneTranscriber();
  const [runtime, setRuntime] = useState<ReturnType<typeof createListExtractionDemo>>();

  useEffect(() => {
    const demo = createListExtractionDemo();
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

  if (!runtime) return <p role="status">Preparing dictation…</p>;
  return (
    <ListExtractionDemo
      runtime={runtime}
      connect={connect}
      listening={microphone.listening}
      captureBusy={microphone.busy}
      controls={
        <div className="extraction-actions">
          <button type="button" onClick={() => void microphone.toggle()} disabled={microphone.busy}>
            {microphone.listening ? 'Stop listening' : 'Start listening'}
          </button>
          <span role="status">
            {microphone.state.error?.message ??
              (microphone.listening ? 'Listening locally' : 'Microphone off')}
          </span>
        </div>
      }
    />
  );
};

/** Mount the independently downloaded demo with its local model transport. */
export const mountApp = (container: HTMLElement) => {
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
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${credential}`,
              },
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
  createRoot(container).render(
    <main className="extraction-standalone">
      <App connect={connect} />
    </main>
  );
};
