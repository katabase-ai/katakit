import { useEffect, type ContextType } from 'react';
import mitt from 'mitt';
import { MicrophoneTranscriberContext } from '@katakit/transcription/react';
import type { AudioSource } from '@katakit/transcript-ingestion';
import { Bingo } from '../../examples/demos/bingo/src/bingo/bingo';
import { createGalleryDemo, type GalleryDemoViewProps } from './createGalleryDemo';
import type { GalleryInputSink } from './createGallerySpeech';
import { useGallerySpeech } from './GallerySpeechProvider';

type Microphone = NonNullable<ContextType<typeof MicrophoneTranscriberContext>>;

// One emitter per gallery visit. Capture stays with the gallery across word list changes.
const createBingoInput = () => {
  const emitter: Microphone['emitter'] = mitt();
  let audioSource: AudioSource | undefined;
  return {
    emitter,
    getAudioSource: () => audioSource,
    callbacks: {
      onAudioSource: source => {
        audioSource = source;
        emitter.emit('audioSource', source);
      },
      onWordAdded: word => emitter.emit('evidence', { type: 'wordAdded', word }),
      onWordUpdated: word => emitter.emit('evidence', { type: 'wordUpdated', word }),
      onWordFinalized: word => emitter.emit('evidence', { type: 'wordFinalized', word }),
      onUtteranceAdded: utterance =>
        emitter.emit('evidence', { type: 'utteranceAdded', utterance }),
      onUtteranceUpdated: utterance =>
        emitter.emit('evidence', { type: 'utteranceUpdated', utterance }),
      onUtteranceFinalized: utterance =>
        emitter.emit('evidence', { type: 'utteranceFinalized', utterance }),
      onTurnAdded: turn => emitter.emit('evidence', { type: 'turnAdded', turn }),
      onTurnUpdated: turn => emitter.emit('evidence', { type: 'turnUpdated', turn }),
      onTurnFinalized: turn => emitter.emit('evidence', { type: 'turnFinalized', turn }),
    },
    flush: () => emitter.emit('flush'),
    close: () => emitter.emit('close'),
  } satisfies GalleryInputSink & Pick<Microphone, 'emitter' | 'getAudioSource'>;
};

const BingoView = ({
  runtime,
  ...props
}: GalleryDemoViewProps<ReturnType<typeof createBingoInput>>) => {
  const session = useGallerySpeech();
  const level = session?.snapshot.level ?? 0;
  useEffect(() => runtime.emitter.emit('level', level), [runtime, level]);
  if (!session) return null;
  const { owner, snapshot } = session;
  const listening = snapshot.input.phase === 'running';
  return (
    <MicrophoneTranscriberContext
      value={{
        emitter: runtime.emitter,
        sink: undefined,
        getAudioSource: runtime.getAudioSource,
        state: snapshot.input,
        listening,
        busy: snapshot.transitioning || snapshot.starting || snapshot.blocked,
        toggle: async () => {
          await (listening ? owner.stop() : owner.start());
        },
      }}
    >
      <Bingo {...props} />
    </MicrophoneTranscriberContext>
  );
};

export const BingoGalleryDemo = createGalleryDemo({
  createRuntime: createBingoInput,
  View: BingoView,
});
