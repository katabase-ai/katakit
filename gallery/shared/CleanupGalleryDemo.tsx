import { useCallback } from 'react';
import { createCleanupDemo } from '../../examples/demos/transcript-cleanup/src/createCleanupDemo';
import { CleanupDemo } from '../../examples/demos/transcript-cleanup/src/CleanupDemo';
import { CleanupError } from '../../examples/demos/transcript-cleanup/src/cleanupModel';
import { GalleryCaptureControls } from './GalleryCaptureControls';
import { GalleryDemo } from './GalleryDemo';
import { useGalleryDemoHeader } from './GalleryDemoHeader';
import { GalleryModelError, useGalleryModel } from './galleryModel';
import { useGallerySpeech } from './GallerySpeechProvider';

const toCleanupError = (error: unknown) =>
  error instanceof GalleryModelError ? new CleanupError(error.message, error.policy) : error;

/** The gallery owns capture and remote admission; the example owns prompts and accepted output. */
export const CleanupGalleryDemo = () => {
  const model = useGalleryModel();
  const speech = useGallerySpeech();
  const hasHeader = useGalleryDemoHeader();
  const connectGallery = model.connect;
  const connect = useCallback(
    async ({ signal }: { signal: AbortSignal }) => {
      try {
        const connection = await connectGallery!({ signal });
        return {
          ...connection,
          requestCompletion: async (input: { body: string; signal: AbortSignal }) => {
            try {
              return await connection.requestCompletion(input);
            } catch (error) {
              throw toCleanupError(error);
            }
          },
        };
      } catch (error) {
        throw toCleanupError(error);
      }
    },
    [connectGallery]
  );
  const phase = speech?.snapshot.input.phase;
  return (
    <GalleryDemo
      create={createCleanupDemo}
      render={runtime => (
        <CleanupDemo
          runtime={runtime}
          connect={connectGallery && connect}
          showIntroduction={!hasHeader}
          listening={phase === 'running'}
          captureBusy={
            !!speech?.snapshot.transitioning ||
            phase === 'loading' ||
            phase === 'starting' ||
            phase === 'stopping'
          }
          controls={<GalleryCaptureControls />}
          renderModelControls={model.renderControls}
          connectionHelp={
            model.settingsNotice ? (
              false
            ) : (
              <p>
                {model.configure ? (
                  <>
                    No inference is configured. You can still dictate locally.{' '}
                    <button
                      type="button"
                      className="site-button"
                      onClick={() => model.configure?.('inference')}
                    >
                      Configure inference
                    </button>
                  </>
                ) : (
                  'Remote inference is not available here. You can still dictate locally.'
                )}
              </p>
            )
          }
        />
      )}
    />
  );
};
