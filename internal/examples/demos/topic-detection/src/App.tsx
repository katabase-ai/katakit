import { useEffect, useState, useSyncExternalStore, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import type { TranscriptionState } from './audio/transcriber';
import { createTopicDemo } from './topic/createTopicDemo';
import { TopicDemo } from './topic/TopicDemo';
import { TopicRequestError } from './topic/model';
import { createAudioInput, type AudioInput } from './audio/createAudioInput';
import { AudioControls } from './audio/AudioControls';
import { MultipleAudioControls } from './audio/MultipleAudioControls';
import {
  createMultipleAudioInput,
  type MultipleAudioInput,
} from './audio/createMultipleAudioInput';
import styles from './audio/audio.module.css';
import { StandaloneDemo } from './ui/StandaloneDemo';
import './standalone.css';

type Runtime = ReturnType<typeof createTopicDemo>;
const App = () => {
  const [runtime, setRuntime] = useState<Runtime>();
  const [inputState, setInputState] = useState<TranscriptionState>({ phase: 'idle' });
  const [audio, setAudio] = useState<AudioInput>();
  const [multiple, setMultiple] = useState<MultipleAudioInput>();
  useEffect(() => {
    let mounted = true;
    const current = createTopicDemo();
    const input = createAudioInput({
      onFinal: segment => current.ingestSegment(segment),
      onTurnEnd: sourceId => current.completeTurnForSource(sourceId),
      onProvisional: text => current.updateProvisional(text),
      onStop: () => current.flush(),
      onState: state => {
        if (mounted) setInputState(state);
      },
    });
    const multi = createMultipleAudioInput(current);
    setRuntime(current);
    setAudio(input);
    setMultiple(multi);
    const hidden = () => {
      if (document.hidden && !input.captureWhileHidden()) void input.stop();
      if (document.hidden) multi.stopHidden();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', hidden);
      current.topic.pause();
      // The audio owner stops/drains before disposing recognition and closing its sink.
      void (async () => {
        try {
          const results = await Promise.allSettled([input.dispose(), multi.dispose()]);
          for (const result of results)
            if (result.status === 'rejected') reportError(result.reason);
        } catch (error) {
          reportError(error);
        } finally {
          current.flush();
          current.close();
        }
      })();
    };
  }, []);
  if (!runtime || !audio || !multiple) return <p role="status">Preparing demo…</p>;
  return (
    <StandaloneTopic runtime={runtime} audio={audio} multiple={multiple} inputState={inputState} />
  );
};

const StandaloneTopic = ({
  runtime,
  audio,
  multiple,
  inputState,
}: {
  runtime: Runtime;
  audio: AudioInput;
  multiple: MultipleAudioInput;
  inputState: TranscriptionState;
}) => {
  const [mode, setMode] = useState<'single' | 'multiple'>('single');
  const [switching, setSwitching] = useState(false);
  const [startOnSelect, setStartOnSelect] = useState(true);
  const [error, setError] = useState('');
  const multi = useSyncExternalStore(
    listener => {
      const subscription = multiple.state$.subscribe(listener);
      return () => subscription.unsubscribe();
    },
    () => multiple.state$.value
  );
  const changeMode = (next: 'single' | 'multiple') => {
    if (mode === next || switching) return;
    setSwitching(true);
    setError('');
    void (async () => {
      try {
        if (mode === 'single') await audio.stop();
        else await multiple.stopAll();
        setMode(next);
      } catch (error_) {
        setError(error_ instanceof Error ? error_.message : String(error_));
      } finally {
        setSwitching(false);
      }
    })();
  };
  return (
    <StandaloneDemo
      title="Topic detection"
      description="One editable topic from one or several audio sources."
      controls={
        <div className={styles.modeControls}>
          <label className={styles.modeLabel}>
            Audio mode
            <select
              value={mode}
              disabled={switching}
              onChange={event => changeMode(event.target.value as 'single' | 'multiple')}
            >
              <option value="single">One source</option>
              <option value="multiple">Multiple sources</option>
            </select>
          </label>
          {mode === 'single' ? (
            <>
              <label className={styles.modeLabel}>
                <input
                  type="checkbox"
                  checked={startOnSelect}
                  onChange={event => setStartOnSelect(event.target.checked)}
                />
                Start on selection
              </label>
              <AudioControls
                input={audio}
                disabled={switching}
                startOnSelect={startOnSelect}
                publicWidget
              />
            </>
          ) : (
            <MultipleAudioControls owner={multiple} disabled={switching} />
          )}
          {mode === 'multiple' && (
            <p className={styles.modeHint}>
              Try speaking while a clip plays, or share a tab. Each source has its own controls; all
              finalized words contribute to the same topic.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      }
    >
      <TopicDemo
        runtime={runtime}
        connect={connect}
        listening={mode === 'single' ? inputState.phase === 'running' : multi.listening}
        provisionalSources={mode === 'multiple' ? multi.drafts : undefined}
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
