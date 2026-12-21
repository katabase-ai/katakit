import { transcriptionModels } from './galleryCapture';
import { useGallerySpeech } from './GallerySpeechProvider';

/** The current host supplies the available local adapters and owns the selection across visits. */
export const GalleryTranscriptionModel = ({
  setup = false,
  stopBeforeChange = false,
}: {
  setup?: boolean;
  /** A finished game may still have the microphone open for an immediate replay. */
  stopBeforeChange?: boolean;
}) => {
  const session = useGallerySpeech();
  if (!session) return null;
  // The pinned gallery still has the older Moonshine/Whisper catalogue in Configure models.
  if (!setup && !transcriptionModels.some(model => model.id === 'vosk')) return null;
  const { snapshot, owner } = session;
  const locked =
    snapshot.blocked ||
    snapshot.transitioning ||
    ['loading', 'starting', 'stopping'].includes(snapshot.input.phase) ||
    (snapshot.input.phase === 'running' && !stopBeforeChange);
  return (
    <label className={setup ? undefined : 'gallery-transcription-model'}>
      {setup ? 'Model' : 'Transcription model'}
      <select
        className={setup ? undefined : 'site-select'}
        aria-label="Transcription model"
        value={snapshot.model}
        disabled={locked}
        onChange={async event => {
          const model = transcriptionModels.find(choice => choice.id === event.target.value);
          if (!model || model.id === snapshot.model) return;
          if (stopBeforeChange && snapshot.input.phase === 'running') await owner.stop();
          await owner.select(model.id);
        }}
      >
        {transcriptionModels.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
};
