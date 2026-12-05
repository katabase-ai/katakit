import { useId, type ReactNode } from 'react';
import { MicrophoneIndicator } from '@katakit/react';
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
  const statusId = useId();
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
      <div className="standalone-capture">
        <MicrophoneIndicator active={active} level={level} />
        <button
          type="button"
          onClick={onToggle}
          disabled={busy}
          className="standalone-capture-button"
          aria-describedby={statusId}
          aria-label={
            active
              ? 'Pause listening'
              : settingUp
                ? undefined
                : startLabel === 'Start'
                  ? 'Start listening'
                  : startLabel
          }
        >
          {active ? stopLabel : settingUp ? 'Preparing…' : input.error ? 'Try again' : startLabel}
        </button>
        <span id={statusId} role="status">
          {status}
        </span>
      </div>
      {children}
      {input.error && (
        <p className="standalone-capture-error" role="alert">
          {input.error.message}
        </p>
      )}
    </>
  );
};
