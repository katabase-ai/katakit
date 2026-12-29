import { useCallback } from 'react';
import { WordRushDemo } from '../../examples/demos/word-rush/src/WordRushDemo';
import { createWordRushSession } from '../../examples/demos/word-rush/src/word-rush/session';
import { WordRushRequestError } from '../../examples/demos/word-rush/src/wordRushModel';
import { GalleryDemo } from './GalleryDemo';
import { GalleryModelError, useGalleryModel } from './galleryModel';
import { useGallerySpeech } from './GallerySpeechProvider';
import { useGalleryDemoHeader } from './GalleryDemoHeader';
import { GalleryMicrophoneIndicator } from './GalleryMicrophoneIndicator';
import { GalleryCaptureControls } from './GalleryCaptureControls';

const toGameError = (error: unknown) =>
  error instanceof GalleryModelError
    ? new WordRushRequestError(error.message, error.policy)
    : error;

export const WordRushGalleryDemo = () => {
  const session = useGallerySpeech();
  const model = useGalleryModel();
  const hasHeader = useGalleryDemoHeader();
  const connectGallery = model.connect;
  const connect = useCallback(
    async (input: { signal: AbortSignal }) => {
      try {
        const connection = await connectGallery!(input);
        const decisions = connection.decisions;
        if (!decisions)
          throw new WordRushRequestError(
            'This connection does not provide a Jev judge. Use managed inference or an OpenRouter connection.'
          );
        return {
          ...connection,
          decisions: {
            ...decisions,
            requestDecision: async (request: { body: string; signal: AbortSignal }) => {
              try {
                return await decisions.requestDecision(request);
              } catch (error) {
                throw toGameError(error);
              }
            },
          },
          requestCompletion: async (request: { body: string; signal: AbortSignal }) => {
            try {
              return await connection.requestCompletion(request);
            } catch (error) {
              throw toGameError(error);
            }
          },
        };
      } catch (error) {
        throw toGameError(error);
      }
    },
    [connectGallery]
  );
  const owner = session?.owner;
  const stopListening = useCallback(async () => {
    await owner?.stop();
  }, [owner]);
  const startListening = useCallback(
    async (signal: AbortSignal) => {
      if (!owner) return false;
      const cancel = async () => {
        try {
          await owner.cancel();
        } catch {
          /* The shared owner presents cleanup failures. */
        }
      };
      signal.addEventListener('abort', cancel, { once: true });
      try {
        signal.throwIfAborted();
        await owner.start();
        return !signal.aborted && owner.getSnapshot().input.phase === 'running';
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    },
    [owner]
  );
  const isListening = useCallback(() => owner?.getSnapshot().input.phase === 'running', [owner]);
  const input = session?.snapshot.input;
  const microphoneError = session?.snapshot.error ?? input?.error?.message;
  return (
    <>
      {!hasHeader && (
        <>
          <h1>Word rush</h1>
          <p>Say your answers. Fill the board.</p>
        </>
      )}
      <GalleryDemo
        preload={!!connectGallery}
        create={createWordRushSession}
        render={runtime => (
          <WordRushDemo
            session={runtime}
            capture={{
              state: input ?? { phase: 'idle' },
              start: startListening,
              stop: stopListening,
              isListening,
              disabled:
                !session ||
                session.snapshot.blocked ||
                session.snapshot.transitioning ||
                !session.snapshot.attached,
            }}
            connect={connectGallery && connect}
            renderConnection={model.renderControls}
            renderAction={action => (
              <div className="gallery-capture-controls gallery-capture-action">
                {action.label === 'End round' || action.label === 'Finishing…' ? (
                  <button
                    type="button"
                    className="word-rush-mic-stop"
                    aria-label={action.label === 'End round' ? 'Stop round' : 'Finishing round'}
                    title={action.label === 'End round' ? 'Stop round' : 'Finishing round'}
                    disabled={action.disabled}
                    onClick={action.onClick}
                  >
                    <GalleryMicrophoneIndicator
                      recording={input?.phase === 'running'}
                      level={session?.snapshot.level ?? 0}
                      size="small"
                    />
                  </button>
                ) : (
                  <GalleryCaptureControls
                    action={{ ...action, className: 'gallery-capture-toggle' }}
                  />
                )}
                {input?.phase === 'loading' && !action.status ? (
                  <span role="status">Downloading speech model…</span>
                ) : (
                  action.status && <span role="status">{action.status}</span>
                )}
              </div>
            )}
          />
        )}
      />
      {microphoneError && microphoneError !== input?.error?.message && (
        <p role="alert">
          {microphoneError}
          {session?.snapshot.blocked && ' Reload this page to try again.'}
        </p>
      )}
    </>
  );
};
