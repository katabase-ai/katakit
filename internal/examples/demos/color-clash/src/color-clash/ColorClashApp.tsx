import { useState } from 'react';
import { moonshine, type MoonshineEvents } from '@katakit/transcription/adapters/moonshine';
import {
  useMicrophone,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import { DemoPageWrapper } from '../ui/DemoPageWrapper';
import { ColorClash } from './ColorClash';

type SessionState = { phase: 'open' | 'cancelled' } | { phase: 'failed'; message: string };
type PlayState =
  | { phase: 'menu' | 'requesting' }
  | { phase: 'failed'; message: string }
  | { phase: 'round'; id: string };

export const App = () => {
  const [session, setSession] = useState<SessionState>({ phase: 'open' });
  return (
    <DemoPageWrapper
      title="Color clash"
      description="Say the ink color, not the word. Speech stays on your device."
    >
      <section className="color-clash" aria-label="Color clash game">
        {session.phase === 'open' ? (
          <SpeechSession
            onCancel={() => setSession({ phase: 'cancelled' })}
            onError={({ error }) => setSession({ phase: 'failed', message: error.message })}
          />
        ) : (
          <div className="color-clash-stage">
            <div className="color-clash-message">
              {session.phase === 'failed' && <p role="alert">{session.message}</p>}
              <button
                type="button"
                className="color-clash-play"
                onClick={() => setSession({ phase: 'open' })}
              >
                {session.phase === 'failed' ? 'Try again' : 'Prepare speech'}
              </button>
            </div>
          </div>
        )}
      </section>
    </DemoPageWrapper>
  );
};

const SpeechSession = ({
  onCancel,
  onError,
}: {
  onCancel: () => void;
  onError: (event: MoonshineEvents['error']) => void;
}) => {
  const microphone = useMicrophone();
  const transcriber = useTranscriber({
    adapter: moonshine({ arch: 'small' }),
    input: microphone.stream,
    sampleRate: microphone.sampleRate,
  });
  useTranscriberListeners(transcriber, { error: onError });
  const [playState, setPlayState] = useState<PlayState>({ phase: 'menu' });

  const play = async () => {
    setPlayState({ phase: 'requesting' });
    try {
      await microphone.enable();
      setPlayState({ phase: 'round', id: crypto.randomUUID() });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setPlayState({
        phase: 'failed',
        message:
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'Microphone access needed. Allow Microphone in site settings, then try again.'
            : message,
      });
    }
  };

  if (playState.phase === 'round') {
    return (
      <ColorClash
        key={playState.id}
        transcriber={transcriber}
        onFinish={microphone.enabled ? microphone.disable : undefined}
        onPlayAgain={play}
      />
    );
  }
  return (
    <div className="color-clash-stage">
      <div className="color-clash-message">
        <h3>Color clash</h3>
        <p>
          Say the <strong>ink color</strong>, not the word. You have 20 seconds.
        </p>
        {playState.phase === 'requesting' ? (
          <p role="status">Allow microphone access to play…</p>
        ) : transcriber.state.status !== 'active' ? (
          <>
            <p role="status">
              {transcriber.state.status === 'loading'
                ? `Loading speech model · ${Math.round(transcriber.state.progress * 100)}%`
                : 'Preparing speech recognition…'}
            </p>
            <button type="button" className="color-clash-play" onClick={onCancel}>
              Cancel
            </button>
          </>
        ) : (
          <>
            {playState.phase === 'failed' && <p role="alert">{playState.message}</p>}
            <button type="button" className="color-clash-play" onClick={play}>
              {playState.phase === 'failed' ? 'Try again' : 'Play'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
