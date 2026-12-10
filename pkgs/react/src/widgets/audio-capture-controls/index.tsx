import { useCallback, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { MicrophoneIndicator } from '../microphone-indicator';
import { SourceInstance, type AudioCaptureInstance } from './source-instance';
import {
  SourcePicker,
  type AudioCaptureAddSourceOption,
  type AudioCaptureSourceOption,
} from './source-picker';
import { audioCaptureControlsStyles } from './styles';

export type { AudioCaptureSourceOption, AudioCaptureAddSourceOption } from './source-picker';
export type {
  AudioCaptureInstance,
  AudioCaptureInstanceAction,
  AudioCaptureActionIcon,
} from './source-instance';

type DirectCaptureProps = {
  active: boolean;
  level?: number;
  /** Visible button text, including any loading or retry wording chosen by the host. */
  buttonText: string;
  /** Accessible button name; defaults to the visible text. */
  buttonLabel?: string;
  /** Description announced when focus reaches the button and as a status update. */
  status: string;
  onToggle: () => void;
};

/** The host owns capture, source handoffs, permissions and consent in every mode. */
export type AudioCaptureControlsProps<Value extends string = string> = {
  /** Disables selection and source menus while the host is unavailable. */
  disabled?: boolean;
  /** Optional host error, for example when adding a source fails. */
  error?: string;
} & (
  | (DirectCaptureProps & {
      mode?: 'microphone';
      sources?: never;
      sourceLabel?: never;
      value?: never;
      onSourceChange?: never;
    })
  | (DirectCaptureProps & {
      mode: 'single-source';
      /** Described alternatives; at least one with a unique value. */
      sources: readonly AudioCaptureSourceOption<Value>[];
      sourceLabel: string;
      value: Value;
      /** Called by the source card button; the host decides when to display the new value. */
      onSourceChange: (value: Value) => void;
    })
  | {
      mode: 'multiple-sources';
      /** Each add-source choice has a direct host action. Previewing never invokes it. */
      sources: readonly AudioCaptureAddSourceOption<Value>[];
      sourceLabel: string;
      /** Captured instances; IDs are unique even when source types repeat. */
      instances: readonly AudioCaptureInstance<Value>[];
      active?: never;
      level?: never;
      buttonText?: never;
      buttonLabel?: never;
      status?: never;
      onToggle?: never;
      value?: never;
      onSourceChange?: never;
    }
);

/** Render capture controls in microphone, single-source or multiple-sources mode. */
export const AudioCaptureControls = <Value extends string>(
  props: AudioCaptureControlsProps<Value>
) => {
  const { error, disabled } = props;
  const statusId = useId();
  if (props.mode === 'multiple-sources') {
    if (new Set(props.instances.map(instance => instance.id)).size !== props.instances.length)
      throw new Error('AudioCaptureControls instance IDs must be unique');
    if (
      props.instances.some(
        instance => !props.sources.some(source => source.value === instance.source)
      )
    )
      throw new Error('AudioCaptureControls instance source must match an add-source option');
  }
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
            {props.mode === 'multiple-sources' ? (
              <div className="multi-controls">
                <ul className="source-list" aria-label="Audio sources">
                  {props.instances.length ? (
                    props.instances.map(instance => (
                      <SourceInstance key={instance.id} instance={instance} disabled={disabled} />
                    ))
                  ) : (
                    <li
                      className="empty-indicator"
                      role="status"
                      aria-label="No audio sources added"
                    >
                      <span aria-hidden="true">
                        <MicrophoneIndicator active={false} />
                      </span>
                    </li>
                  )}
                </ul>
                <SourcePicker
                  mode="add"
                  className="source-picker"
                  label={props.sourceLabel}
                  options={props.sources}
                  disabled={disabled}
                />
              </div>
            ) : (
              <div className="controls">
                <MicrophoneIndicator active={props.active} level={props.level} />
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
                <button
                  type="button"
                  className="capture-action"
                  disabled={disabled}
                  onClick={props.onToggle}
                  aria-label={props.buttonLabel}
                  aria-describedby={statusId}
                >
                  {props.buttonText}
                </button>
                <span id={statusId} className="status" role="status">
                  {props.status}
                </span>
              </div>
            )}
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
