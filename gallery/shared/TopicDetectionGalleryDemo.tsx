import { createTopicDemo } from '../../examples/demos/topic-detection/src/topic/createTopicDemo';
import { TopicDemo } from '../../examples/demos/topic-detection/src/topic/TopicDemo';
import { TopicRequestError } from '../../examples/demos/topic-detection/src/topic/model';
import { GalleryCaptureControls } from './GalleryCaptureControls';
import { GalleryDemo } from './GalleryDemo';
import { useGalleryDemoHeader } from './GalleryDemoHeader';
import { useGallerySpeech } from './GallerySpeechProvider';
import { useDemoModel } from './galleryModel';

export const TopicDetectionGalleryDemo = () => {
  const model = useDemoModel(TopicRequestError);
  const listening = useGallerySpeech()?.snapshot.input.phase === 'running';
  const hasHeader = useGalleryDemoHeader();
  return (
    <GalleryDemo
      preload
      create={createTopicDemo}
      render={runtime => (
        <TopicDemo
          runtime={runtime}
          listening={listening}
          showIntroduction={!hasHeader}
          controls={<GalleryCaptureControls mode="single-source" />}
          connect={model.connect}
          connectionHelp={model.settingsNotice ? false : undefined}
          renderModelControls={model.renderControls}
        />
      )}
    />
  );
};
