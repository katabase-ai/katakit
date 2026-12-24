import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import './standalone.css';
import { KatakitDevTools } from '@katakit/react';
import { useMicrophone, useMicrophoneLevel, useTranscriber } from '@katakit/transcription/react';
import { AudioCaptureControls } from './ui/AudioCaptureControls';
import { DemoPageWrapper } from './ui/DemoPageWrapper';
import { Bingo as BingoView } from './bingo/bingo';
import {
  defaultModel,
  TranscriptionModelPicker,
  type TranscriptionModel,
} from './ui/TranscriptionModel';
import { TranscriberContext } from './bingo/TranscriberContext';

/** The copied example owns its input and runtime without importing any gallery code. */
const BrowserBingoDemo = () => {
  const microphone = useMicrophone();
  const [model, setModel] = useState<TranscriptionModel>(defaultModel);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');
  const microphoneLevel = useMicrophoneLevel(microphone);

  const transcriber = useTranscriber({
    adapter: model.adapter(),
    input: microphone,
    sampleRate: microphone.sampleRate,
  });

  const start = async () => {
    setRequesting(true);
    setError('');
    try {
      await microphone.enable();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not open the microphone.');
    } finally {
      setRequesting(false);
    }
  };

  return (
    <TranscriberContext value={transcriber}>
      <DemoPageWrapper
        title="Bingo"
        description="Say it in the conversation. See it on the card. Five in a row wins!"
        controls={
          <>
            <AudioCaptureControls
              state={transcriber.state}
              requesting={requesting}
              active={microphone.enabled}
              level={microphoneLevel}
              onEnable={start}
              onDisable={microphone.disable}
            />
            <TranscriptionModelPicker
              model={model}
              disabled={requesting || microphone.enabled}
              onChange={next => {
                setError('');
                setModel(next);
              }}
            />
          </>
        }
      >
        {error && <p role="alert">{error}</p>}
        <BingoView
          showIntroduction={false}
          onWordListChange={() => {
            microphone.disable();
          }}
        />
      </DemoPageWrapper>
    </TranscriberContext>
  );
};

const App = () => (
  <>
    <KatakitDevTools />
    <BrowserBingoDemo />
  </>
);

createRoot(document.getElementById('root')!).render(<App />);
