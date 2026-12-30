import { createInputs } from '../../internal/examples/demos/noise-suppression/src/audio';
import { NoiseSuppression } from '../../internal/examples/demos/noise-suppression/src/NoiseSuppression';
import { GalleryAudioPicker, GalleryCaptureControls } from '../shared/GalleryCaptureControls';
import { GalleryDemo } from '../shared/GalleryDemo';
import { useGalleryDemoHeader } from '../shared/GalleryDemoHeader';
import { openGalleryTab } from '../shared/galleryMedia';

const create = () => createInputs(openGalleryTab);

export const NoiseSuppressionGalleryDemo = () => {
  const embedded = useGalleryDemoHeader();
  return (
    <GalleryDemo
      create={create}
      render={inputs => (
        <NoiseSuppression
          inputs={inputs}
          embedded={embedded}
          renderPlayback={action => (
            <GalleryCaptureControls action={{ ...action, secondary: action.label === 'Pause' }} />
          )}
          picker={(source, choose) => <GalleryAudioPicker value={source} onChoose={choose} />}
        />
      )}
    />
  );
};
