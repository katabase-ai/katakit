import { useId } from 'react';
import { transcriptionModels } from './galleryCapture';
import { useGallerySpeech } from './GallerySpeechProvider';

export const GalleryTranscriptionModel = ({ heading = false }: { heading?: boolean }) => {
  const id = useId();
  const session = useGallerySpeech();
  if (!session) return null;
  const { snapshot, owner } = session;
  const locked =
    snapshot.blocked ||
    snapshot.transitioning ||
    ['loading', 'starting', 'stopping', 'running'].includes(snapshot.input.phase);
  const label = <label htmlFor={id}>Default transcription model</label>;
  return (
    <div className="gallery-transcription-field">
      {heading ? <h2>{label}</h2> : label}
      <select
        id={id}
        className="site-select"
        value={snapshot.model}
        disabled={locked}
        onChange={event => {
          const model = transcriptionModels.find(choice => choice.id === event.target.value);
          if (!model || model.id === snapshot.model) return;
          void owner.select(model.id);
        }}
      >
        {transcriptionModels.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
};
