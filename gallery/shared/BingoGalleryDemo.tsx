import { Bingo } from '../../examples/demos/bingo/src/bingo/bingo';
import { createGalleryDemo, type GalleryDemoViewProps } from './createGalleryDemo';
import {
  createGalleryMicrophoneInput,
  GalleryMicrophoneProvider,
} from './GalleryMicrophoneProvider';
import { useGallerySpeech } from './GallerySpeechProvider';

const BingoView = ({
  runtime,
  ...props
}: GalleryDemoViewProps<ReturnType<typeof createGalleryMicrophoneInput>>) => {
  const session = useGallerySpeech();
  if (!session) return null;
  const { owner } = session;
  return (
    <GalleryMicrophoneProvider emitter={runtime.emitter}>
      <Bingo
        {...props}
        onWordListChange={async () => {
          const phase = owner.getSnapshot().input.phase;
          if (['loading', 'starting'].includes(phase)) await owner.cancel();
          else if (phase === 'running') await owner.stop();
        }}
      />
    </GalleryMicrophoneProvider>
  );
};

export const BingoGalleryDemo = createGalleryDemo({
  createRuntime: createGalleryMicrophoneInput,
  View: BingoView,
});
