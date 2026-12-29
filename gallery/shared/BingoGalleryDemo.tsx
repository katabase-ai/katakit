import { Bingo as PublicBingo } from '../../examples/demos/bingo/src/bingo/bingo';
import type { ComponentType, ReactNode } from 'react';
import { createGalleryDemo, type GalleryDemoViewProps } from './createGalleryDemo';
import { GalleryCaptureControls } from './GalleryCaptureControls';
import { useGalleryEvents } from './galleryEvents';
import {
  createGalleryMicrophoneInput,
  GalleryMicrophoneProvider,
} from './GalleryMicrophoneProvider';
import { useGallerySpeech } from './GallerySpeechProvider';

// The checked-in public example is promoted after npm release. Local Vite resolves
// this source import to editable Bingo; the controls prop serves the pinned snapshot.
const Bingo = PublicBingo as ComponentType<{
  controls?: ReactNode;
  showIntroduction?: boolean;
  capture?: {
    phase:
      | 'idle'
      | 'loading'
      | 'ready'
      | 'starting'
      | 'running'
      | 'stopping'
      | 'error'
      | 'disposed';
    busy?: boolean;
    error?: string;
    start: () => void;
    pause: () => void;
    cancel: () => void;
  };
  renderAction?: (action: {
    kind: 'start' | 'capture';
    label: string;
    secondary?: boolean;
    disabled?: boolean;
    onClick: () => void;
  }) => ReactNode;
  onWordListChange?: () => Promise<void>;
}>;

const BingoView = ({
  runtime,
  ...props
}: GalleryDemoViewProps<ReturnType<typeof createGalleryMicrophoneInput>>) => {
  const session = useGallerySpeech();
  const { report } = useGalleryEvents();
  if (!session) return null;
  const { owner, snapshot } = session;
  return (
    <GalleryMicrophoneProvider emitter={runtime.emitter}>
      <Bingo
        {...props}
        capture={{
          phase: snapshot.input.phase,
          busy:
            snapshot.starting || snapshot.transitioning || snapshot.blocked || !snapshot.attached,
          error:
            snapshot.error && snapshot.error !== snapshot.input.error?.message
              ? snapshot.error
              : snapshot.input.error?.message,
          start: () => void owner.start(),
          pause: () => void owner.stop(),
          cancel: () => void owner.cancel(),
        }}
        renderAction={action => (
          <GalleryCaptureControls
            action={{
              label: action.label,
              secondary: action.secondary,
              className: action.kind === 'start' ? 'bingo-play' : 'bingo-capture-button',
              disabled:
                action.disabled ||
                snapshot.blocked ||
                (snapshot.transitioning && !action.secondary) ||
                !snapshot.attached,
              onClick: () => {
                if (action.kind === 'start' && !action.secondary)
                  report({ type: 'demoControlUsed', control: 'play' });
                action.onClick();
              },
            }}
          />
        )}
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
