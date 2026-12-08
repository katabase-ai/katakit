import { useEffect, type ContextType, type ReactNode } from 'react';
import mitt from 'mitt';
import { MicrophoneTranscriberContext } from '@katakit/transcription/react';
import type { GalleryInputSink } from './createGallerySpeech';
import { useGallerySpeech } from './GallerySpeechProvider';
import { finalSegmentEvent, provisionalSegmentEvent } from './microphoneSegmentEvents';

type Microphone = NonNullable<ContextType<typeof MicrophoneTranscriberContext>>;

// Each lease has its own emitter so draining speech stays with the outgoing demo.
export const createGalleryMicrophoneInput = () => {
  const emitter: Microphone['emitter'] = mitt();
  return {
    emitter,
    ingestSegment: segment => emitter.emit(finalSegmentEvent, segment),
    updateProvisional: text => emitter.emit(provisionalSegmentEvent, text),
    flush: () => emitter.emit('flush'),
    close: () => emitter.emit('close'),
  } satisfies GalleryInputSink & Pick<Microphone, 'emitter'>;
};

export const GalleryMicrophoneProvider = ({
  emitter,
  children,
}: {
  emitter: Microphone['emitter'];
  children: ReactNode;
}) => {
  const session = useGallerySpeech();
  const level = session?.snapshot.level ?? 0;
  useEffect(() => emitter.emit('level', level), [emitter, level]);
  if (!session) return null;
  const { owner, snapshot } = session;
  const listening = snapshot.input.phase === 'running';
  return (
    <MicrophoneTranscriberContext
      value={{
        emitter,
        state: snapshot.input,
        listening,
        busy: snapshot.transitioning || snapshot.starting || snapshot.blocked,
        toggle: async () => {
          await (listening ? owner.stop() : owner.start());
        },
      }}
    >
      {children}
    </MicrophoneTranscriberContext>
  );
};
