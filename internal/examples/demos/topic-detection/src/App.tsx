import { useEffect, useState, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import type { TranscriptionState } from '@katakit/transcription';
import { createTopicDemo } from './topic/createTopicDemo';
import { TopicDemo } from './topic/TopicDemo';
import { topicSubtitle } from './topic/copy';
import { TopicRequestError } from './topic/model';
import { createAudioInput, type AudioInput } from './audio/createAudioInput';
import { AudioControls } from './audio/AudioControls';
import { StandaloneDemo } from './ui/StandaloneDemo';
import './standalone.css';

type Runtime = ReturnType<typeof createTopicDemo>;
const App = () => {
  const [runtime, setRuntime] = useState<Runtime>();
  const [inputState, setInputState] = useState<TranscriptionState>({ phase: 'idle' });
  const [audio, setAudio] = useState<AudioInput>();
  useEffect(() => {
    let mounted = true;
    const current = createTopicDemo();
    const input = createAudioInput({
      onFinal: segment => current.ingestSegment(segment),
      onProvisional: text => current.updateProvisional(text),
      onStop: () => current.flush(),
      onState: state => {
        if (mounted) setInputState(state);
      },
    });
    setRuntime(current);
    setAudio(input);
    const hidden = () => {
      if (document.hidden && !input.captureWhileHidden()) void input.stop();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', hidden);
      current.topic.pause();
      // The audio owner stops/drains before disposing recognition and closing its sink.
      void (async () => {
        try {
          await input.dispose();
        } catch (error) {
          reportError(error);
        } finally {
          current.flush();
          current.close();
        }
      })();
    };
  }, []);
  if (!runtime || !audio) return <p role="status">Preparing demo…</p>;
  return (
    <StandaloneDemo
      title="Topic detection"
      description={topicSubtitle}
      controls={<AudioControls input={audio} />}
    >
      <TopicDemo
        runtime={runtime}
        connect={connect}
        listening={inputState.phase === 'running'}
        showIntroduction={false}
      />
    </StandaloneDemo>
  );
};

const endpoint = import.meta.env.VITE_TOPIC_ENDPOINT;
const credential = import.meta.env.VITE_TOPIC_CREDENTIAL;
const connect: ComponentProps<typeof TopicDemo>['connect'] =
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
            throw new TopicRequestError(
              'The model request failed. Check your endpoint and allowance.',
              {
                terminal: [401, 402, 403].includes(response.status),
                code: 'request_failed',
              }
            );
          return response.json();
        },
      })
    : undefined;

createRoot(document.getElementById('root')!).render(<App />);
