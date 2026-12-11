import { createRoot } from 'react-dom/client';
import './standalone.css';
import { KatakitDevTools } from '@katakit/react';
import { useMicrophone, useMicrophoneLevel, useTranscriber } from '@katakit/transcription/react';
import { AudioCaptureControls } from './ui/AudioCaptureControls';
import { DemoPageWrapper } from './ui/DemoPageWrapper';
import { Bingo as BingoView } from './bingo/bingo';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { TranscriberContext } from './bingo/TranscriberContext';

/** The copied example owns its input and runtime without importing any gallery code. */
const BrowserBingoDemo = () => {
  const microphone = useMicrophone();

  const microphoneLevel = useMicrophoneLevel(microphone);

  const transcriber = useTranscriber({
    adapter: moonshine({ arch: 'small' }),
    input: microphone.stream,
    sampleRate: microphone.sampleRate,
  });

  return (
    <TranscriberContext value={transcriber}>
      {JSON.stringify(transcriber.state)}
      <DemoPageWrapper
        title="Bingo"
        description="Say it in the conversation. See it on the card. Five in a row wins!"
        controls={
          <AudioCaptureControls
            active={microphone.enabled}
            level={microphoneLevel}
            onEnable={() => microphone.enable()}
          />
        }
      >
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
