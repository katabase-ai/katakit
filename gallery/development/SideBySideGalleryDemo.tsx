import {
  comparisonDescription,
  comparisonTitle,
  ComparisonView,
} from '../../internal/examples/demos/side-by-side-transcription/src/ComparisonView';
import { createComparison } from '../../internal/examples/demos/side-by-side-transcription/src/createComparison';
import { transcriptionModels } from '../../internal/examples/demos/side-by-side-transcription/src/ui/TranscriptionModel';
import { GalleryCaptureControls } from '../shared/GalleryCaptureControls';
import { GalleryDemo } from '../shared/GalleryDemo';
import { useGalleryDemoHeader } from '../shared/GalleryDemoHeader';
import { useGallerySpeech } from '../shared/GallerySpeechProvider';

const createVisit = () => {
  const runtime = createComparison();
  return {
    ...runtime,
    ingestSegment: runtime.a.ingestSegment,
    updateProvisional: runtime.a.updateProvisional,
    completeTurn: runtime.a.completeTurn,
    comparison: runtime.b,
  };
};

export const SideBySideGalleryDemo = () => {
  const hasHeader = useGalleryDemoHeader();
  const session = useGallerySpeech();
  return (
    <GalleryDemo
      create={createVisit}
      render={runtime => {
        if (!session) return null;
        const { owner, snapshot } = session;
        const a = transcriptionModels.find(choice => choice.id === snapshot.model);
        const b = transcriptionModels.find(choice => choice.id === snapshot.comparisonModel);
        if (!a || !b) return null;
        return (
          <>
            {!hasHeader && (
              <>
                <h1>{comparisonTitle}</h1>
                <p>{comparisonDescription}</p>
              </>
            )}
            <GalleryCaptureControls />
            <ComparisonView
              runtime={runtime}
              a={{ model: a, select: model => void owner.select(model.id) }}
              b={{ model: b, select: model => void owner.select(model.id, 'comparison') }}
              locked={
                snapshot.blocked || snapshot.transitioning || snapshot.input.phase === 'running'
              }
            />
          </>
        );
      }}
    />
  );
};
