import { useCallback, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { MicrophoneIndicator } from './microphone-indicator';
import { audioCaptureControlsStyles } from './audio-capture-controls-styles';

/** Display-only capture controls. The caller decides what clicking means and owns capture. */
export type AudioCaptureControlsProps = {
  active: boolean;
  level?: number;
  /** Visible button text, including any loading or retry wording chosen by the host. */
  buttonText: string;
  /** Accessible button name; defaults to the visible text. */
  buttonLabel?: string;
  /** Description announced when focus reaches the button and as a status update. */
  status: string;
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
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const host = useCallback((node: HTMLDivElement | null) => {
    if (node) setRoot(node.shadowRoot ?? node.attachShadow({ mode: 'open' }));
  }, []);
  return (
    <div ref={host} data-katakit-audio-capture-controls="">
      {root &&
        createPortal(
          <>
            <style>{audioCaptureControlsStyles}</style>
            <div className="controls">
              <MicrophoneIndicator active={active} level={level} />
              <button
                type="button"
                disabled={disabled}
                onClick={onToggle}
                aria-label={buttonLabel}
                aria-describedby={statusId}
              >
                {buttonText}
              </button>
              <span id={statusId} className="status" role="status">
                {status}
              </span>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </>,
          root
        )}
    </div>
  );
};
