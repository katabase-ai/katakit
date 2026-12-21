import { useEffect, useMemo, useRef, useState } from 'react';
import { moonshine, type MoonshineEvents } from '@katakit/transcription/adapters/moonshine';
import {
  useMicrophone,
  useMicrophoneLevel,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import { Notice, SelectField } from '../ui/controls';
import { AudioCaptureControls } from '../ui/AudioCaptureControls';
import { DemoPageWrapper } from '../ui/DemoPageWrapper';
import { defaultModel, models, type ModelId } from './models';
import { createTranscriptionDemo } from './createTranscriptionDemo';
import { TranscriptView } from './TranscriptView';
import styles from './transcription.module.css';

/** The transcript belongs to the visit; only the speech hooks remount when the model changes. */
export const Transcription = () => {
  const [runtime, setRuntime] = useState<ReturnType<typeof createTranscriptionDemo>>();
  const [model, setModel] = useState<ModelId>(defaultModel);
  useEffect(() => {
    const visit = createTranscriptionDemo();
    setRuntime(visit);
    return visit.close;
  }, []);

  if (!runtime) return <p role="status">Preparing transcript…</p>;
  if (!window.crossOriginIsolated || !navigator.mediaDevices?.getUserMedia) {
    return (
      <Notice tone="error">
        Open the demo on localhost or HTTPS with microphone access and COOP/COEP isolation headers.
      </Notice>
    );
  }
  return <Recording key={model} runtime={runtime} model={model} onModelChange={setModel} />;
};

const Recording = ({
  runtime,
  model,
  onModelChange,
}: {
  runtime: ReturnType<typeof createTranscriptionDemo>;
  model: ModelId;
  onModelChange: (model: ModelId) => void;
}) => {
  const microphone = useMicrophone();
  const level = useMicrophoneLevel(microphone);
  const transcriber = useTranscriber({
    adapter: moonshine({ arch: model }),
    input: microphone,
    sampleRate: microphone.sampleRate,
  });
  const sourceId = useRef<string>(undefined);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');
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
      turnEnd: runtime.completeTurn,
      error: ({ error }: MoonshineEvents['error']) => setError(error.message),
    }),
    [runtime]
  );
  useTranscriberListeners(transcriber, listeners);

  const start = async () => {
    setRequesting(true);
    setError('');
    try {
      await microphone.enable();
      sourceId.current = crypto.randomUUID();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not open the microphone.');
    } finally {
      setRequesting(false);
    }
  };
  const pause = () => {
    microphone.disable();
    sourceId.current = undefined;
    runtime.flush();
  };
  const preparing = transcriber.state.status !== 'active';
  return (
    <DemoPageWrapper
      title="Transcription"
      description="Your browser turns microphone audio into text on this device."
      controls={
        preparing ? (
          <span role="status">
            {transcriber.state.status === 'loading'
              ? `Loading ${models[model]} · ${Math.round(transcriber.state.progress * 100)}%`
              : `Preparing ${models[model]}…`}
          </span>
        ) : requesting ? (
          <span role="status">Allow microphone access to start listening.</span>
        ) : (
          <AudioCaptureControls
            state={microphone.enabled ? 'active' : 'inactive'}
            active={microphone.enabled}
            level={level}
            onEnable={start}
            onDisable={pause}
          />
        )
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      <TranscriptView
        runtime={runtime}
        showIntroduction={false}
        controls={
          <div className={styles.modelPicker}>
            <SelectField
              id="transcription-model"
              label="Transcription model"
              hint="Change models between recordings. Your transcript stays here."
              value={model}
              disabled={preparing || requesting || microphone.enabled}
              onChange={event => {
                // Replacing the adapter cancels its pending turnEnd.
                runtime.completeTurn();
                onModelChange(event.target.value as ModelId);
              }}
            >
              {Object.entries(models).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </SelectField>
          </div>
        }
      />
    </DemoPageWrapper>
  );
};
