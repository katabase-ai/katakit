import { useCallback, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { MicrophoneIndicator } from '../microphone-indicator';
import { SourcePicker, type AudioCaptureSourceOption } from './source-picker';
import { audioCaptureControlsStyles } from './styles';

export type { AudioCaptureSourceOption } from './source-picker';

/** The host owns capture, source handoffs, permissions and consent in every mode. */
export type AudioCaptureControlsProps<Value extends string = string> = {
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
  /** Disables both the source selector (if present) and the capture action. */
  disabled?: boolean;
  onToggle: () => void;
} & (
  | {
      mode?: 'microphone';
      sources?: never;
      sourceLabel?: never;
      value?: never;
      onSourceChange?: never;
      values?: never;
      onSourcesChange?: never;
    }
  | {
      mode: 'single-source';
      /** Described alternatives; at least one with a unique value. */
      sources: readonly AudioCaptureSourceOption<Value>[];
      sourceLabel: string;
      value: Value;
      /** Selection only; stop/drain the old input before updating value. */
      onSourceChange: (value: Value) => void;
      values?: never;
      onSourcesChange?: never;
    }
  | {
      mode: 'multiple-sources';
      /** Described sources that the host can capture together. */
      sources: readonly AudioCaptureSourceOption<Value>[];
      sourceLabel: string;
      values: readonly Value[];
      /** Selection only; the host owns any active input changes. */
      onSourcesChange: (values: Value[]) => void;
      value?: never;
      onSourceChange?: never;
    }
);

/** Render capture controls in microphone, single-source or multiple-sources mode. */
export const AudioCaptureControls = <Value extends string>(
  props: AudioCaptureControlsProps<Value>
) => {
  const { active, level, buttonText, buttonLabel, status, error, disabled, onToggle } = props;
  const statusId = useId();
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const host = useCallback((node: HTMLDivElement | null) => {
    if (node) setRoot(node.shadowRoot ?? node.attachShadow({ mode: 'open' }));
  }, []);
  return (
    <div ref={host} data-katakit-audio-capture-controls="" data-mode={props.mode ?? 'microphone'}>
      {root &&
        createPortal(
          <>
            <style>{audioCaptureControlsStyles}</style>
            <div className="controls">
              <MicrophoneIndicator active={active} level={level} />
              {props.mode === 'single-source' && (
                <SourcePicker
                  mode="single"
                  className="source-picker"
                  label={props.sourceLabel}
                  options={props.sources}
                  value={props.value}
                  onChange={props.onSourceChange}
                  disabled={disabled}
                />
              )}
              {props.mode === 'multiple-sources' && (
                <SourcePicker
                  mode="multiple"
                  className="source-picker"
                  label={props.sourceLabel}
                  options={props.sources}
                  values={props.values}
                  onChange={props.onSourcesChange}
                  disabled={disabled}
                />
              )}
              <button
                type="button"
                className="capture-action"
                disabled={
                  disabled ||
                  (props.mode === 'multiple-sources' && props.values.length === 0 && !active)
                }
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
