import { useState, type ReactNode } from 'react';
import {
  defaultModel,
  ModelStatus,
  TranscriptionModelPicker,
  type SpeechEvents,
  type TranscriptionModel,
} from '../ui/TranscriptionModel';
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

const Page = ({ controls, children }: { controls?: ReactNode; children: ReactNode }) => (
  <DemoPageWrapper
    title="Color clash"
    description="Say the ink color, not the word. Speech stays on your device."
    controls={controls}
  >
    <section className="color-clash" aria-label="Color clash game">
      {children}
    </section>
  </DemoPageWrapper>
);

export const App = () => {
  const [session, setSession] = useState<SessionState>({ phase: 'open' });
  const [model, setModel] = useState<TranscriptionModel>(defaultModel);
  return session.phase === 'open' ? (
    <SpeechSession
      model={model}
      onModelChange={setModel}
      onCancel={() => setSession({ phase: 'cancelled' })}
      onError={({ error }) => setSession({ phase: 'failed', message: error.message })}
    />
  ) : (
    <Page>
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
    </Page>
  );
};

const SpeechSession = ({
  model,
  onModelChange,
  onCancel,
  onError,
}: {
  model: TranscriptionModel;
  onModelChange: (model: TranscriptionModel) => void;
  onCancel: () => void;
  onError: (event: SpeechEvents['error']) => void;
}) => {
  const microphone = useMicrophone();
  const transcriber = useTranscriber({
    adapter: model.adapter(),
    input: microphone,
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

  const picker = (
    <TranscriptionModelPicker
      model={model}
      disabled={playState.phase === 'requesting' || microphone.enabled}
      onChange={onModelChange}
    />
  );
  return (
    <Page controls={picker}>
      {playState.phase === 'round' ? (
        <ColorClash
          key={playState.id}
          transcriber={transcriber}
          onFinish={microphone.enabled ? microphone.disable : undefined}
          onPlayAgain={play}
          renderAction={
            transcriber.state.status === 'active'
              ? undefined
              : () => <ModelStatus state={transcriber.state} />
          }
        />
      ) : (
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
                <ModelStatus state={transcriber.state} />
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
      )}
    </Page>
  );
};
