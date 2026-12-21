import type { ContextType, ReactNode } from 'react';
import mitt from 'mitt';
import type { GalleryInputSink } from '../shared/createGallerySpeech';
import { TranscriberContext } from '../../internal/examples/demos/bingo/src/bingo/TranscriberContext';

type Transcriber = ContextType<typeof TranscriberContext>;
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
