import type { ReactNode } from 'react';
import { AudioCaptureControls as CaptureWidget } from '@katakit/react';
import type { TranscriptionState } from '@katakit/transcription';

export { MicrophoneIndicator } from '@katakit/react';

/** Presentation only: the standalone host remains responsible for capture and cleanup. */
export const AudioCaptureControls = ({
  input,
  active,
  level,
  busy,
  onToggle,
  startLabel = 'Start',
  stopLabel = 'Pause',
  children,
}: {
  input: TranscriptionState;
  active: boolean;
  level?: number;
  busy?: boolean;
  onToggle: () => void;
  startLabel?: string;
  stopLabel?: string;
  children?: ReactNode;
}) => {
  const settingUp = input.phase === 'loading' || input.phase === 'starting';
  const status =
    input.phase === 'loading'
      ? `Downloading speech model…${input.progress === undefined ? '' : ` ${Math.round(input.progress * 100)}%`}`
      : input.phase === 'starting'
        ? 'Allow microphone access in your browser.'
        : active
          ? 'Listening locally'
          : 'Microphone off';
  return (
    <>
      <CaptureWidget
        active={active}
        level={level}
        disabled={busy}
        onToggle={onToggle}
        status={status}
        buttonText={
          active ? stopLabel : settingUp ? 'Preparing…' : input.error ? 'Try again' : startLabel
        }
        buttonLabel={
          active
            ? 'Pause listening'
            : settingUp
              ? undefined
              : startLabel === 'Start'
                ? 'Start listening'
                : startLabel
        }
        error={input.error?.message}
      />
      {children}
    </>
  );
};
