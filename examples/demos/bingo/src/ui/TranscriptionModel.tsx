import { moonshine, type MoonshineEvents } from '@katakit/transcription/adapters/moonshine';
import { vosk, type VoskEvents } from '@katakit/transcription/adapters/vosk';
import type { TranscriberState } from '@katakit/transcription/react';

export type SpeechEvents = MoonshineEvents | VoskEvents;

export const defaultModel = {
  id: 'moonshine-small',
  label: 'Moonshine Small Streaming',
  adapter: () => moonshine({ arch: 'small' }),
} as const;

/** Choosing a model is independent of starting its worker or opening the microphone. */
export const transcriptionModels = [
  {
    id: 'moonshine-tiny',
    label: 'Moonshine Tiny Streaming',
    adapter: () => moonshine({ arch: 'tiny' }),
  },
  defaultModel,
  {
    id: 'moonshine-medium',
    label: 'Moonshine Medium Streaming',
    adapter: () => moonshine({ arch: 'medium' }),
  },
  { id: 'vosk', label: 'Vosk Small US English', adapter: () => vosk() },
] as const;
export type TranscriptionModel = (typeof transcriptionModels)[number];

export const TranscriptionModelPicker = ({
  model,
  disabled,
  onChange,
}: {
  model: TranscriptionModel;
  disabled: boolean;
  onChange: (model: TranscriptionModel) => void;
}) => (
  <label className="standalone-model">
    Transcription model
    <select
      value={model.id}
      disabled={disabled}
      onChange={event => {
        const selected = transcriptionModels.find(choice => choice.id === event.target.value);
        if (selected && selected !== model) onChange(selected);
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

/** Vosk prepares without reporting download progress. */
export const ModelStatus = ({ state }: { state: TranscriberState }) => {
  if (state.status === 'active') return null;
  if (state.status === 'error')
    return (
      <span role="alert">Could not load the speech model. Choose another model to retry.</span>
    );
  return (
    <span role="status">
      {state.status === 'loading'
        ? `Loading speech model · ${Math.round(state.progress * 100)}%`
        : 'Preparing speech recognition…'}
    </span>
  );
};
