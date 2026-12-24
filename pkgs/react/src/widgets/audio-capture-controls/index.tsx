import { useId } from 'react';
import { ShadowRootHost } from '../../shadow-root-host';
import { MicrophoneIndicator } from '../microphone-indicator';
import { SourceInstance, type AudioCaptureInstance } from './source-instance';
import {
  SourcePicker,
  type AudioCaptureAddSourceOption,
  type AudioCaptureSourceOption,
} from './source-picker';
import { audioCaptureControlsStyles } from './styles';
import stylesheet from 'virtual:katakit-stylesheet';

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
  status?: string;
  /** Optional error reported by the host, announced as an alert. */
  error?: string;
  disabled?: boolean;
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
      /** Null initially shows the source prompt without starting capture. */
      value: Value | null;
      /** Default true; false selects a source but requires the outer Start action. */
      startOnSelect?: boolean;
      /** Called from the option click; request browser pickers synchronously and commit value only after a valid grant. */
      onSourceChange: (value: Value, options: { start: boolean }) => void;
    })
  | {
      mode: 'multiple-sources';
      /** Addable source types; previewing never invokes the host. */
      sources: readonly AudioCaptureAddSourceOption<Value>[];
      sourceLabel: string;
      /** Default true; false asks the host to create an idle, individually startable instance. */
      startOnAdd?: boolean;
      /** Called in the option activation gesture. Request file or tab pickers here, before awaiting. The host owns grants, IDs, instances, and cancellation. */
      onAddSource: (value: Value, options: { start: boolean }) => void;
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
  return (
    <ShadowRootHost data-katakit-audio-capture-controls="" data-mode={props.mode ?? 'microphone'}>
      <>
        <link rel="stylesheet" href={stylesheet} />
        <style>{audioCaptureControlsStyles}</style>
        {props.mode === 'multiple-sources' ? (
          <div className="multi-controls">
            <ul className="source-list" aria-label="Audio sources">
              {props.instances.length ? (
                props.instances.map(instance => (
                  <SourceInstance key={instance.id} instance={instance} disabled={disabled} />
                ))
              ) : (
                <li className="empty-indicator" role="status" aria-label="No audio sources added">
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
              startOnAdd={props.startOnAdd ?? true}
              onAddSource={props.onAddSource}
              disabled={disabled}
            />
          </div>
        ) : (
          <div className="controls flex flex-wrap items-center gap-2">
            <MicrophoneIndicator active={props.active} level={props.level} />
            {props.mode === 'single-source' && (
              <SourcePicker
                mode="single"
                className="source-picker"
                label={props.sourceLabel}
                options={props.sources}
                value={props.value}
                startOnSelect={props.startOnSelect ?? true}
                onChange={props.onSourceChange}
                disabled={disabled}
              />
            )}
            <button
              type="button"
              className="capture-action min-h-11 min-w-24 cursor-pointer border rounded-[var(--radius-input,6px)] px-[0.85rem] font-inherit font-semibold disabled:(cursor-default opacity-60)"
              disabled={disabled || (props.mode === 'single-source' && props.value === null)}
              onClick={props.onToggle}
              aria-label={props.buttonLabel}
              aria-describedby={props.status ? statusId : undefined}
            >
              {props.buttonText}
            </button>
            {props.status && (
              <span
                id={statusId}
                className="text-[0.8125rem] text-[var(--color-muted,#667085)]"
                role="status"
              >
                {props.status}
              </span>
            )}
          </div>
        )}
        {error && (
          <p className="my-3 text-[var(--color-error,#b42318)]" role="alert">
            {error}
          </p>
        )}
      </>
    </ShadowRootHost>
  );
};
