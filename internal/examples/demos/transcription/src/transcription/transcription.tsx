import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  useMicrophone,
  useMicrophoneLevel,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import { Notice } from '../ui/controls';
import { AudioCaptureControls } from '../ui/AudioCaptureControls';
import { DemoPageWrapper } from '../ui/DemoPageWrapper';
import {
  defaultModel,
  ModelStatus,
  transcriptionModels,
  TranscriptionModelPicker,
  type TranscriptionModel,
} from '../ui/TranscriptionModel';
import { createTranscriptionDemo } from './createTranscriptionDemo';
import { TranscriptView } from './TranscriptView';
import {
  comparisonDescription,
  comparisonTitle,
  ComparisonView,
  createComparison,
} from './ComparisonView';

export const Transcription = () => (
  <Visit create={createTranscriptionDemo} render={runtime => <Recording runtime={runtime} />} />
);

export const SideBySideTranscription = () => (
  <Visit create={createComparison} render={runtime => <Comparison runtime={runtime} />} />
);

const Visit = <T extends { close: () => void }>({
  create,
  render,
}: {
  create: () => T;
  render: (runtime: T) => ReactNode;
}) => {
  const [runtime, setRuntime] = useState<T>();
  useEffect(() => {
    const visit = create();
    setRuntime(visit);
    return visit.close;
  }, [create]);

  if (!runtime) return <p role="status">Preparing transcript…</p>;
  if (!window.crossOriginIsolated || !navigator.mediaDevices?.getUserMedia) {
    return (
      <Notice tone="error">
        Open the demo on localhost or HTTPS with microphone access and COOP/COEP isolation headers.
      </Notice>
    );
  }
  return render(runtime);
};

const useRecording = ({ flush }: { flush: () => void }) => {
  const microphone = useMicrophone();
  const level = useMicrophoneLevel(microphone);
  const sourceId = useRef<string>(undefined);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');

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
    flush();
  };
  return {
    microphone,
    sourceId,
    error,
    setError,
    locked: requesting || microphone.enabled,
    controls: { requesting, active: microphone.enabled, level, onEnable: start, onDisable: pause },
  };
};

/** Each recognizer subscribes to the same multicast input, with its own turn timer and log. */
const useRecognition = (
  runtime: ReturnType<typeof createTranscriptionDemo>,
  recording: ReturnType<typeof useRecording>,
  initial: TranscriptionModel
) => {
  const [model, setModel] = useState(initial);
  const { microphone, sourceId, setError } = recording;
  const transcriber = useTranscriber({
    adapter: model.adapter(),
    input: microphone,
    sampleRate: microphone.sampleRate,
  });
  useTranscriberListeners(transcriber, {
    provisionalSegment: ({ text }) => {
      if (sourceId.current) runtime.updateProvisional(text);
    },
    segment: segment => {
      if (sourceId.current)
        runtime.ingestSegment({ ...segment, sourceId: sourceId.current, id: crypto.randomUUID() });
    },
    turnEnd: runtime.completeTurn,
    error: ({ error }) => {
      if (sourceId.current) recording.controls.onDisable();
      setError(error.message);
    },
  });
  return {
    model,
    state: transcriber.state,
    select: (next: TranscriptionModel) => {
      // Replacing the adapter cancels its pending turnEnd.
      runtime.completeTurn();
      setError('');
      setModel(next);
    },
  };
};

const Recording = ({ runtime }: { runtime: ReturnType<typeof createTranscriptionDemo> }) => {
  const recording = useRecording(runtime);
  const { model, state, select } = useRecognition(runtime, recording, defaultModel);
  return (
    <DemoPageWrapper
      title="Transcription"
      description="Your browser turns microphone audio into text on this device."
      controls={
        <>
          <AudioCaptureControls state={state} {...recording.controls} />
          <TranscriptionModelPicker model={model} disabled={recording.locked} onChange={select} />
        </>
      }
    >
      {recording.error && <Notice tone="error">{recording.error}</Notice>}
      <TranscriptView runtime={runtime} showIntroduction={false} />
    </DemoPageWrapper>
  );
};

const Comparison = ({ runtime }: { runtime: ReturnType<typeof createComparison> }) => {
  const recording = useRecording(runtime);
  const a = useRecognition(runtime.a, recording, defaultModel);
  const b = useRecognition(
    runtime.b,
    recording,
    transcriptionModels.find(choice => choice.id === 'vosk')!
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
      {recording.error && <Notice tone="error">{recording.error}</Notice>}
      <ComparisonView
        runtime={runtime}
        a={{ ...a, status: <ModelStatus state={a.state} /> }}
        b={{ ...b, status: <ModelStatus state={b.state} /> }}
        locked={recording.locked}
      />
    </DemoPageWrapper>
  );
};
