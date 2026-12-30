import type { ContextType, ReactNode } from 'react';
import mitt from 'mitt';
import type { GalleryInputSink } from './createGallerySpeech';
import { TranscriberContext } from '../../examples/demos/bingo/src/bingo/TranscriberContext';

type Transcriber = ContextType<typeof TranscriberContext>;
// Each lease has its own emitter so draining speech stays with the outgoing demo.
export const createGalleryMicrophoneInput = () => {
  const emitter: Transcriber['emitter'] = mitt();
  return {
    emitter,
    ingestSegment: ({ text, startMs = 0, endMs = startMs }) =>
      emitter.emit('segment', { text, startMs, endMs }),
    updateProvisional: text => emitter.emit('provisionalSegment', { text }),
    completeTurn: () => emitter.emit('turnEnd'),
    close: () => emitter.all.clear(),
  } satisfies GalleryInputSink & Pick<Transcriber, 'emitter'>;
};

export const GalleryMicrophoneProvider = ({
  emitter,
  children,
}: Pick<Transcriber, 'emitter'> & { children: ReactNode }) => (
  <TranscriberContext value={{ emitter, state: { status: 'active' } }}>
    {children}
  </TranscriberContext>
);
