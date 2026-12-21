import { useEffect, useRef, useState } from 'react';
import {
  useMicrophone,
  useMicrophoneLevel,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import { AudioCaptureControls } from './ui/AudioCaptureControls';
import { DemoPageWrapper } from './ui/DemoPageWrapper';
import {
  defaultModel,
  ModelStatus,
  transcriptionModels,
  type TranscriptionModel,
} from './ui/TranscriptionModel';
import { createComparison, type Comparison } from './createComparison';
import { comparisonDescription, comparisonTitle, ComparisonView } from './ComparisonView';
import styles from './comparison.module.css';

export const SideBySideTranscription = () => {
  const [runtime, setRuntime] = useState<Comparison>();
  useEffect(() => {
    const visit = createComparison();
    setRuntime(visit);
    return visit.close;
  }, []);

  if (!window.crossOriginIsolated || !navigator.mediaDevices?.getUserMedia) {
    return (
      <p className={styles.error} role="alert">
        Open the demo on localhost or HTTPS with microphone access and COOP/COEP isolation headers.
      </p>
    );
  }
  return runtime ? <Recording runtime={runtime} /> : <p role="status">Preparing transcripts…</p>;
};

const useRecording = (runtime: Comparison) => {
  const microphone = useMicrophone();
  const level = useMicrophoneLevel(microphone);
  const sourceId = useRef<string>(undefined);
  const [requesting, setRequesting] = useState(false);
  const [failure, setError] = useState('');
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
    sourceId.current = undefined;
    microphone.disable();
    runtime.flush();
  };
  return {
    microphone,
    sourceId,
    failure,
    locked: requesting || microphone.enabled,
    controls: { requesting, active: microphone.enabled, level, onEnable: start, onDisable: pause },
    onError: (reason: Error) => {
      if (sourceId.current) pause();
      setError(reason.message);
    },
    clearError: () => setError(''),
  };
};

const Recording = ({ runtime }: { runtime: Comparison }) => {
  const recording = useRecording(runtime);
  const a = useRecognition(runtime.a, recording, defaultModel);
  const b = useRecognition(
    runtime.b,
    recording,
    transcriptionModels.find(m => m.id === 'vosk')!
  );

  return (
    <DemoPageWrapper
      title={comparisonTitle}
      description={comparisonDescription}
      controls={
        a.state.status === 'active' &&
        b.state.status === 'active' && (
          <AudioCaptureControls state={a.state} {...recording.controls} />
        )
      }
    >
      {recording.failure && (
        <p className={styles.error} role="alert">
          {recording.failure}
        </p>
      )}
      <ComparisonView
        runtime={runtime}
        a={{ ...a, status: <ModelStatus state={a.state} /> }}
        b={{ ...b, status: <ModelStatus state={b.state} /> }}
        locked={recording.locked}
      />
    </DemoPageWrapper>
  );
};

/** Both workers subscribe to the same microphone, but each owns its turn boundaries. */
const useRecognition = (
  input: Comparison['a'],
  { microphone, sourceId, onError, clearError }: ReturnType<typeof useRecording>,
  initial: TranscriptionModel
) => {
  const [model, setModel] = useState(initial);
  const transcriber = useTranscriber({
    adapter: model.adapter(),
    input: microphone,
    sampleRate: microphone.sampleRate,
  });
  useTranscriberListeners(transcriber, {
    provisionalSegment: ({ text }) => {
      if (sourceId.current) input.updateProvisional(text);
    },
    segment: segment => {
      if (sourceId.current)
        input.ingestSegment({ ...segment, sourceId: sourceId.current, id: crypto.randomUUID() });
    },
    turnEnd: input.completeTurn,
    error: ({ error }) => onError(error),
  });
  return {
    model,
    state: transcriber.state,
    select: (next: TranscriptionModel) => {
      // Replacing this worker cancels its pending turnEnd.
      input.completeTurn();
      clearError();
      setModel(next);
    },
  };
};
