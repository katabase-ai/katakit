import { useId } from 'react';
import { ShadowRootHost } from '../../shadow-root-host';
import { MicrophoneIndicator } from '../microphone-indicator';
import { audioCaptureControlsStyles } from './styles';
import stylesheet from 'virtual:katakit-stylesheet';

/** Display-only capture controls. The caller decides what clicking means and owns capture. */
export type AudioCaptureControlsProps = {
  active: boolean;
  level?: number;
  /** Visible button text, including any loading or retry wording chosen by the host. */
  buttonText: string;
  /** Accessible button name; defaults to the visible text. */
  buttonLabel?: string;
  /** Description announced when focus reaches the button and as a status update. */
  status?: string;
  /** Optional error reported by the host, announced as an alert. */
  error?: string;
  disabled?: boolean;
  onToggle: () => void;
};

/** Render a styled microphone and action without requesting permissions or managing audio. */
export const AudioCaptureControls = ({
  active,
  level,
  buttonText,
  buttonLabel,
  status,
  error,
  disabled,
  onToggle,
}: AudioCaptureControlsProps) => {
  const statusId = useId();
  return (
    <ShadowRootHost data-katakit-audio-capture-controls="">
      <>
        <link rel="stylesheet" href={stylesheet} />
        <style>{audioCaptureControlsStyles}</style>
        <div className="flex flex-wrap items-center gap-2">
          <MicrophoneIndicator active={active} level={level} />
          <button
            className="min-h-11 min-w-24 cursor-pointer border rounded-[var(--radius-input,6px)] px-[0.85rem] font-inherit font-semibold disabled:(cursor-default opacity-60)"
            type="button"
            disabled={disabled}
            onClick={onToggle}
            aria-label={buttonLabel}
            aria-describedby={status ? statusId : undefined}
          >
            {buttonText}
          </button>
          {status && (
            <span
              id={statusId}
              className="text-[0.8125rem] text-[var(--color-muted,#667085)]"
              role="status"
            >
              {status}
            </span>
          )}
        </div>
        {error && (
          <p className="my-3 text-[var(--color-error,#b42318)]" role="alert">
            {error}
          </p>
        )}
      </>
    </ShadowRootHost>
  );
};
