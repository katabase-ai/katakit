import { createRoot } from 'react-dom/client';
import { ExtractionError, type ExtractionConnect } from './extractionModel';
import { useEffect, useState, type ComponentProps } from 'react';
import {
  useMicrophoneLevel,
  useMicrophoneTranscriber,
  useMicrophoneTranscriberCallbacks,
} from '@katakit/transcription/react';
import { createListExtractionDemo } from './createListExtractionDemo';
import { ListExtractionDemo } from './ListExtractionDemo';
import { AudioCaptureControls } from './ui/AudioCaptureControls';
import { DemoPageWrapper } from './ui/DemoPageWrapper';
import './standalone.css';

/** Standalone input ownership; gallery embeds supply their own shared capture controls. */
const App = ({ connect }: Pick<ComponentProps<typeof ListExtractionDemo>, 'connect'>) => {
  const microphone = useMicrophoneTranscriber();
  const level = useMicrophoneLevel(microphone);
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
    <DemoPageWrapper
      title="List extraction"
      description="Tell it what to keep. Speak freely and collect selective lists."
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
      <ListExtractionDemo
        runtime={runtime}
        connect={connect}
        listening={microphone.listening}
        captureBusy={microphone.busy}
        showIntroduction={false}
      />
    </DemoPageWrapper>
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
