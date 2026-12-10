import { Bingo as PublicBingo } from '../../examples/demos/bingo/src/bingo/bingo';
import type { ComponentType, ReactNode } from 'react';
import { GalleryDemo } from './GalleryDemo';
import { GalleryCaptureControls } from './GalleryCaptureControls';
import { useGalleryDemoHeader } from './GalleryDemoHeader';
import { useGalleryEvents } from './galleryEvents';
import {
  createGalleryMicrophoneInput,
  GalleryMicrophoneProvider,
} from './GalleryMicrophoneProvider';
import { useGallerySpeech } from './GallerySpeechProvider';

// The checked-in public example is promoted after npm release. Local Vite resolves
// this source import to the editable Bingo with the current host-neutral action API.
// The legacy controls prop keeps the pinned public snapshot playable until promotion.
const Bingo = PublicBingo as ComponentType<{
  controls?: ReactNode;
  showIntroduction?: boolean;
  onCancel?: () => void;
  captureError?: string;
  renderAction?: (action: {
    kind: 'start' | 'capture';
    label: string;
    secondary?: boolean;
    disabled?: boolean;
    onClick: () => void;
  }) => ReactNode;
  onWordListChange?: () => Promise<void>;
}>;

const BingoView = ({ runtime }: { runtime: ReturnType<typeof createGalleryMicrophoneInput> }) => {
  const session = useGallerySpeech();
  const hasHeader = useGalleryDemoHeader();
  const { report } = useGalleryEvents();
  if (!session) return null;
  const { owner, snapshot } = session;
  return (
    <GalleryMicrophoneProvider emitter={runtime.emitter}>
      <Bingo
        controls={<GalleryCaptureControls />}
        showIntroduction={!hasHeader}
        captureError={
          snapshot.error && snapshot.error !== snapshot.input.error?.message
            ? snapshot.error
            : undefined
        }
        onCancel={() => void owner.cancel()}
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

export const BingoGalleryDemo = () => (
  <GalleryDemo
    create={createGalleryMicrophoneInput}
    render={runtime => <BingoView runtime={runtime} />}
  />
);
