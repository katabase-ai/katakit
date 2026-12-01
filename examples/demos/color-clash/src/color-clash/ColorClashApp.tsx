import { useState } from 'react';
import { useMicrophoneTranscriber } from '@katakit/transcription/react';
import { ColorClash } from './ColorClash';
import { createColorClash } from './createColorClash';
import { StandaloneDemo } from '../ui/StandaloneDemo';

/** A fresh owner after cancellation disposes the previous model request and capture. */
const Game = ({ onCancel }: { onCancel: () => void }) => {
  const microphone = useMicrophoneTranscriber({ createSink: createColorClash });
  const game = microphone.sink;
  if (!game) return <p role="status">Preparing game…</p>;
  return (
    <ColorClash
      runtime={game}
      input={microphone.state}
      disabled={microphone.busy}
      onPlay={async () => {
        await microphone.toggle();
        return true;
      }}
      onCancel={onCancel}
      onStop={() => void microphone.toggle()}
    />
  );
};

export const App = () => {
  const [session, setSession] = useState(0);
  return (
    <StandaloneDemo
      title="Color clash"
      description="Say the ink color, not the word. Speech stays on your device."
    >
      <Game key={session} onCancel={() => setSession(value => value + 1)} />
    </StandaloneDemo>
  );
};
