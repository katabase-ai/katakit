import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { createTopicVisit } from './createTopicVisit';
import { TopicDemo } from '../../examples/demos/topic-detection/src/topic/TopicDemo';
import { TopicRequestError } from '../../examples/demos/topic-detection/src/topic/model';
import { GalleryCaptureControls } from './GalleryCaptureControls';
import { GalleryDemo } from './GalleryDemo';
import { useGalleryDemoHeader } from './GalleryDemoHeader';
import { useGallerySpeech } from './GallerySpeechProvider';
import { useDemoModel } from './galleryModel';

export const TopicDetectionGalleryDemo = () => {
  const session = useGallerySpeech();
  const owner = session?.owner;
  const createSource = session?.createSource;
  const create = useCallback(() => createTopicVisit(owner!, createSource!), [owner, createSource]);
  return <GalleryDemo preload create={create} render={visit => <TopicVisit visit={visit} />} />;
};

const TopicVisit = ({ visit }: { visit: ReturnType<typeof createTopicVisit> }) => {
  const model = useDemoModel(TopicRequestError);
  const session = useGallerySpeech()!;
  useSyncExternalStore(visit.subscribe, visit.getSnapshot);
  const instances = visit.controls();
  const [automatic, setAutomatic] = useState(true);
  const file = useRef<HTMLInputElement>(null);
  const fileStarts = useRef(true);
  const preparing = !instances.length && session.snapshot.input.phase === 'loading';
  const hasHeader = useGalleryDemoHeader();
  return (
    <TopicDemo
      runtime={visit.runtime}
      listening={instances.some(instance => instance.active)}
      provisionalSources={visit.drafts()}
      showIntroduction={!hasHeader}
      controls={
        <>
          <GalleryCaptureControls
            mode="multiple-sources"
            instances={instances}
            startOnAdd={automatic}
            onStartOnAddChange={setAutomatic}
            disabled={preparing || session.snapshot.blocked}
            feedback={
              preparing ? (
                <GalleryCaptureControls
                  action={{
                    label: 'Cancel download',
                    secondary: true,
                    onClick: () => void session.owner.cancel(),
                  }}
                />
              ) : !instances.length && session.snapshot.error ? (
                <span role="alert">{session.snapshot.error}</span>
              ) : null
            }
            onAdd={(source, start) => {
              if (source === 'clip') {
                fileStarts.current = start;
                file.current?.click();
              } else visit.add(source, start);
            }}
          />
          <input
            hidden
            type="file"
            ref={file}
            accept="audio/*,video/*"
            aria-label="Choose audio or video clip"
            onChange={event => {
              const selected = event.target.files?.[0];
              event.target.value = '';
              if (selected) visit.add('clip', fileStarts.current, selected);
            }}
          />
        </>
      }
      connect={model.connect}
      connectionHelp={model.settingsNotice ? false : undefined}
      renderModelControls={model.renderControls}
    />
  );
};
