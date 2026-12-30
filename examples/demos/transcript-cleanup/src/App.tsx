import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import {
  useMicrophoneTranscriber,
  useMicrophoneLevel,
  useMicrophoneTranscriberCallbacks,
} from '@katakit/transcription/react';
import { createCleanupDemo, type CleanupRuntime } from './createCleanupDemo';
import { CleanupDemo } from './CleanupDemo';
import { CleanupError, type CleanupConnect } from './cleanupModel';
import { AudioCaptureControls } from './ui/AudioCaptureControls';
import { DemoPageWrapper, StandaloneCapture } from './ui/DemoPageWrapper';
import './standalone.css';

/** Standalone owns its capture; gallery attaches the same demo to shared input instead. */
const App = ({ connect }: { connect?: CleanupConnect }) => {
  const microphone = useMicrophoneTranscriber();
  const level = useMicrophoneLevel(microphone);
  const [runtime, setRuntime] = useState<CleanupRuntime>();
  useEffect(() => {
    const demo = createCleanupDemo();
    setRuntime(demo);
    return demo.close;
  }, []);
  useMicrophoneTranscriberCallbacks(microphone, {
    onUtterance: runtime?.ingestSegment,
    onProvisionalUtterance: runtime?.updateProvisional,
    onFlush: runtime?.flush,
  });
  if (!runtime) return <p role="status">Preparing dictation…</p>;
  return (
    <DemoPageWrapper
      title="Transcript cleanup"
      description="Turn spoken text into something easier to share. Try different prompts and compare the result with what you said."
    >
      <CleanupDemo
        runtime={runtime}
        connect={connect}
        listening={microphone.listening}
        captureBusy={microphone.busy}
        showIntroduction={false}
        controls={
          <StandaloneCapture>
            <AudioCaptureControls
              input={microphone.state}
              active={microphone.listening}
              busy={microphone.busy}
              level={level}
              onToggle={() => void microphone.toggle()}
            />
          </StandaloneCapture>
        }
      />
    </DemoPageWrapper>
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
