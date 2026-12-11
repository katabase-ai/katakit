import { useCallback, type ComponentProps, type ComponentType } from 'react';
import {
  createAudioInput,
  type AudioInput,
} from '../../examples/demos/topic-detection/src/audio/createAudioInput';
import { AudioControls as TopicAudioControls } from '../../examples/demos/topic-detection/src/audio/AudioControls';
import { createTopicDemo } from '../../examples/demos/topic-detection/src/topic/createTopicDemo';
import { TopicDemo } from '../../examples/demos/topic-detection/src/topic/TopicDemo';
import { TopicRequestError } from '../../examples/demos/topic-detection/src/topic/model';
import {
  GalleryCaptureControls,
  GalleryConsentNotice,
  useGalleryCaptureStart,
} from './GalleryCaptureControls';
import { GalleryDemo } from './GalleryDemo';
import { GalleryModelError, useGalleryModel } from './galleryModel';
import { GalleryDemoCapture, useGalleryDemoHeader } from './GalleryDemoHeader';
import { useGallerySpeech } from './GallerySpeechProvider';
import { GalleryMicrophoneIndicator } from './GalleryMicrophoneIndicator';
import type { GalleryInputFactory } from './createGallerySpeech';

// Dev resolves the editable demo; production builds use the pinned public snapshot,
// which still handles consent in its card actions until the next package promotion.
const AudioControls = TopicAudioControls as ComponentType<
  ComponentProps<typeof TopicAudioControls> & { onStartSelection?: (label: string) => void }
>;

const createRuntime = () =>
  Object.assign(createTopicDemo(), { audio: undefined as AudioInput | undefined });
const createInput: GalleryInputFactory<ReturnType<typeof createRuntime>> = (options, runtime) => {
  const audio = createAudioInput(options);
  runtime.audio = audio;
  return audio;
};

const toTopicError = (error: unknown) =>
  error instanceof GalleryModelError ? new TopicRequestError(error.message, error.policy) : error;

/** The gallery owns capture and a runtime lease for this visit. */
export const TopicGalleryDemo = () => {
  const model = useGalleryModel();
  const speech = useGallerySpeech();
  const onStartSelection = useGalleryCaptureStart();
  const phase = speech?.snapshot.input.phase;
  const hasHeader = useGalleryDemoHeader();
  const connectGallery = model.connect;
  const connect = useCallback(
    async (input: { signal: AbortSignal }) => {
      try {
        const connection = await connectGallery!(input);
        return {
          ...connection,
          requestCompletion: async (request: { body: string; signal: AbortSignal }) => {
            try {
              return await connection.requestCompletion(request);
            } catch (error) {
              throw toTopicError(error);
            }
          },
        };
      } catch (error) {
        throw toTopicError(error);
      }
    },
    [connectGallery]
  );
  return (
    <GalleryDemo
      create={createRuntime}
      createInput={createInput}
      render={runtime => (
        <TopicDemo
          runtime={runtime}
          controls={
            runtime.audio &&
            speech && (
              <GalleryDemoCapture>
                <AudioControls
                  input={runtime.audio}
                  select={async source => {
                    await speech.owner.stop();
                    await runtime.audio!.select(source);
                  }}
                  start={speech.owner.start}
                  stop={speech.owner.stop}
                  disabled={speech.snapshot.blocked || !speech.snapshot.attached}
                  error={speech.snapshot.error}
                  onStartSelection={onStartSelection}
                  renderMicrophone={({ active, level }) => (
                    <GalleryMicrophoneIndicator recording={active} level={level} />
                  )}
                  renderAction={action => (
                    <GalleryCaptureControls action={{ ...action, showNotice: false }} />
                  )}
                  renderControls={(sources, action) => (
                    <div className="gallery-capture-controls gallery-capture-action gallery-topic-capture">
                      {sources}
                      {action}
                      <GalleryConsentNotice />
                    </div>
                  )}
                />
              </GalleryDemoCapture>
            )
          }
          listening={phase === 'running'}
          showIntroduction={!hasHeader}
          connect={connectGallery && connect}
          connectionHelp={model.settingsNotice ? false : undefined}
          renderModelControls={model.renderControls}
        />
      )}
    />
  );
};
