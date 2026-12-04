import { useState } from 'react';
import { ColorClash } from '../../examples/demos/color-clash/src/color-clash/ColorClash';
import {
  createGalleryMicrophoneInput,
  GalleryMicrophoneProvider,
} from './GalleryMicrophoneProvider';
import { GalleryDemo } from './GalleryDemo';
import { GalleryCaptureControls } from './GalleryCaptureControls';
import { useGallerySpeech } from './GallerySpeechProvider';
import { useGalleryDemoHeader } from './GalleryDemoHeader';
import { useGalleryEvents } from './galleryEvents';

export const ColorClashGalleryDemo = () => {
  const [round, setRound] = useState(0);
  const session = useGallerySpeech();
  const hasHeader = useGalleryDemoHeader();
  const { report } = useGalleryEvents();
  if (!session) return <p role="status">Preparing Color clash…</p>;
  const { snapshot, owner } = session;
  const preparing = ['loading', 'starting'].includes(snapshot.input.phase);
  return (
    <>
      {!hasHeader && (
        <>
          <h1>Color clash</h1>
          <p className="gallery-intro">
            Say the ink color, not the word. Speech stays on your device.
          </p>
        </>
      )}
      <GalleryDemo
        create={createGalleryMicrophoneInput}
        render={({ emitter }) => (
          <GalleryMicrophoneProvider emitter={emitter}>
            <ColorClash
              key={round}
              onPlayAgain={() => setRound(value => value + 1)}
              renderAction={action => (
                <GalleryCaptureControls
                  action={{
                    ...action,
                    className: 'color-clash-play',
                    disabled:
                      action.disabled ||
                      snapshot.blocked ||
                      snapshot.transitioning ||
                      !snapshot.attached,
                    onClick: () => {
                      report({ type: 'demoControlUsed', control: 'play' });
                      action.onClick();
                    },
                  }}
                />
              )}
            />
            {preparing && (
              <GalleryCaptureControls
                action={{
                  label: 'Cancel setup',
                  secondary: true,
                  onClick: () => {
                    report({ type: 'demoControlUsed', control: 'cancel' });
                    void owner.cancel();
                  },
                }}
              />
            )}
            {snapshot.error && snapshot.error !== snapshot.input.error?.message && (
              <p role="alert">
                {snapshot.error}
                {snapshot.blocked && ' Reload this page to try again.'}
              </p>
            )}
          </GalleryMicrophoneProvider>
        )}
      />
    </>
  );
};
