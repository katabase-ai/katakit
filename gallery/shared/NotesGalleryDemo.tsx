import { createNotesDemo } from '../../examples/demos/notes/src/createNotesDemo';
import { NotesDemo } from '../../examples/demos/notes/src/NotesDemo';
import { NotesRequestError } from '../../examples/demos/notes/src/notesModel';
import { GalleryCaptureControls } from './GalleryCaptureControls';
import { GalleryDemo } from './GalleryDemo';
import { useDemoModel } from './galleryModel';
import { useGalleryDemoHeader } from './GalleryDemoHeader';
import { useGallerySpeech } from './GallerySpeechProvider';

/** The gallery's host supplies model admission; shared speech attaches only to this visit's runtime. */
export const NotesGalleryDemo = () => {
  const model = useDemoModel(NotesRequestError);
  const listening = useGallerySpeech()?.snapshot.input.phase === 'running';
  const hasHeader = useGalleryDemoHeader();
  return (
    <GalleryDemo
      preload
      create={createNotesDemo}
      render={runtime => (
        <NotesDemo
          showIntroduction={!hasHeader}
          runtime={runtime}
          listening={listening}
          // The Settings button explains a missing connection, where the remedy is one click away.
          connectionHelp={model.settingsNotice ? false : undefined}
          controls={<GalleryCaptureControls mode="single-source" startOnSelect="tab" />}
          connect={model.connect}
          renderModelControls={model.renderControls}
        />
      )}
    />
  );
};
