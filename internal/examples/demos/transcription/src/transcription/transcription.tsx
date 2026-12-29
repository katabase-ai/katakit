import { useEffect, useMemo, useRef, useState } from 'react';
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
  TranscriptionModelPicker,
  type SpeechEvents,
  type TranscriptionModel,
} from '../ui/TranscriptionModel';
import { createTranscriptionDemo } from './createTranscriptionDemo';
import { TranscriptView } from './TranscriptView';

/** The transcript belongs to the visit; useTranscriber replaces only the selected adapter. */
export const Transcription = () => {
  const [runtime, setRuntime] = useState<ReturnType<typeof createTranscriptionDemo>>();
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
  return <Recording runtime={runtime} />;
};

const Recording = ({ runtime }: { runtime: ReturnType<typeof createTranscriptionDemo> }) => {
  const [model, setModel] = useState<TranscriptionModel>(defaultModel);
  const microphone = useMicrophone();
  const level = useMicrophoneLevel(microphone);
  const transcriber = useTranscriber({
    adapter: model.adapter(),
    input: microphone,
    sampleRate: microphone.sampleRate,
  });
  const sourceId = useRef<string>(undefined);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');
  const listeners = useMemo(
    () => ({
      provisionalSegment: ({ text }: SpeechEvents['provisionalSegment']) => {
        if (sourceId.current) runtime.updateProvisional(text);
      },
      segment: (segment: SpeechEvents['segment']) => {
        if (sourceId.current)
          runtime.ingestSegment({
            ...segment,
            sourceId: sourceId.current,
            id: crypto.randomUUID(),
          });
      },
      turnEnd: runtime.completeTurn,
      error: ({ error }: SpeechEvents['error']) => setError(error.message),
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
  return (
    <DemoPageWrapper
      title="Transcription"
      description="Your browser turns microphone audio into text on this device."
      controls={
        <>
          <AudioCaptureControls
            state={transcriber.state}
            requesting={requesting}
            active={microphone.enabled}
            level={level}
            onEnable={start}
            onDisable={pause}
          />
          <TranscriptionModelPicker
            model={model}
            disabled={requesting || microphone.enabled}
            onChange={next => {
              // Replacing the adapter cancels its pending turnEnd.
              runtime.completeTurn();
              setError('');
              setModel(next);
            }}
          />
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      <TranscriptView runtime={runtime} showIntroduction={false} />
    </DemoPageWrapper>
  );
};
