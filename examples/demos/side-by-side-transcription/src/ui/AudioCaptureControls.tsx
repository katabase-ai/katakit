import { AudioCaptureControls as CaptureWidget } from '@katakit/react';
import type { TranscriberState } from '@katakit/transcription/react';
import { ModelStatus } from './TranscriptionModel';

export { MicrophoneIndicator } from '@katakit/react';

/** Presentation only: the standalone host remains responsible for capture and cleanup. */
export const AudioCaptureControls = ({
  state,
  active,
  requesting,
  level,
  onEnable,
  onDisable,
}: {
  state: TranscriberState;
  active: boolean;
  requesting: boolean;
  level?: number;
  onEnable: () => void;
  onDisable: () => void;
}) => {
  if (state.status !== 'active') return <ModelStatus state={state} />;
  if (requesting) return <span role="status">Allow microphone access to start listening.</span>;
  return (
    <CaptureWidget
      active={active}
      level={level}
      onToggle={active ? onDisable : onEnable}
      buttonText={active ? 'Pause' : 'Start'}
    />
  );
};
