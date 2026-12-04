import { useState } from 'react';
import {
  MicrophoneTranscriberContext,
  useMicrophoneTranscriber,
} from '@katakit/transcription/react';
import { ColorClash } from './ColorClash';
import { DemoPageWrapper } from '../ui/DemoPageWrapper';

export const App = () => {
  const [session, setSession] = useState(0);

  const microphone = useMicrophoneTranscriber();

  return (
    <MicrophoneTranscriberContext value={microphone}>
      <DemoPageWrapper
        title="Color clash"
        description="Say the ink color, not the word. Speech stays on your device."
      >
        <ColorClash key={session} onPlayAgain={() => setSession(value => value + 1)} />
      </DemoPageWrapper>
    </MicrophoneTranscriberContext>
  );
};
