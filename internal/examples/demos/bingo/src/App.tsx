import { createRoot } from 'react-dom/client';
import './standalone.css';
import { KatakitDevTools } from '@katakit/react';
import {
  MicrophoneTranscriberContext,
  useMicrophoneTranscriber,
} from '@katakit/transcription/react';
import { DemoPageWrapper } from './ui/DemoPageWrapper';
import { Bingo as BingoView } from './bingo/bingo';

/** The copied example owns its input and runtime without importing any gallery code. */
const BrowserBingoDemo = () => {
  const microphone = useMicrophoneTranscriber();

  return (
    <MicrophoneTranscriberContext value={microphone}>
      <DemoPageWrapper
        title="Bingo"
        description="Say it in the conversation. See it on the card. Five in a row wins!"
      >
        <BingoView
          showIntroduction={false}
          onWordListChange={async () => {
            if (microphone.listening) await microphone.toggle();
          }}
        />
      </DemoPageWrapper>
    </MicrophoneTranscriberContext>
  );
};

const App = () => (
  <div className="bingo-page-with-tools">
    <div className="bingo-page-tools">
      <KatakitDevTools placement="inline" />
    </div>
    <BrowserBingoDemo />
  </div>
);

createRoot(document.getElementById('root')!).render(<App />);
