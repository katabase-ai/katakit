import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { MicrophoneIndicator } from '../ui/CaptureControls';
import { SelectField } from '../ui/SelectField';
import { type AudioInput, type AudioSource } from './createAudioInput';
import styles from './audio.module.css';

export type AudioAction = {
  label: string;
  onClick: () => void;
  disabled: boolean;
  secondary: boolean;
};
type Props = {
  input: AudioInput;
  select?: (source: AudioSource) => Promise<unknown>;
  start?: () => Promise<unknown>;
  stop?: () => Promise<unknown>;
  disabled?: boolean;
  error?: string;
  renderMicrophone?: (state: { active: boolean; level: number }) => ReactNode;
  /** Gallery supplies its consent-aware button and keeps the notice below the control row. */
  renderAction?: (action: AudioAction) => ReactNode;
  renderControls?: (sourceControls: ReactNode, action: ReactNode) => ReactNode;
};

const sources: readonly { value: AudioSource; label: string; description: string }[] = [
  {
    value: 'microphone',
    label: 'Microphone',
    description:
      'Speak into your microphone. Start asks for microphone access and transcribes your voice on this device.',
  },
  {
    value: 'clip',
    label: 'Upload clip',
    description:
      'Choose an audio or video file. It plays aloud and transcribes on this device, with pause and resume.',
  },
  {
    value: 'tab',
    label: 'Tab audio',
    description:
      'Share a browser tab playing speech, such as a YouTube video or livestream. Enable Share tab audio in the browser picker.',
  },
];

export const AudioControls = (props: Props) => <Controls {...props} />;

const time = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const Controls = ({
  input,
  select = input.select,
  start = input.start,
  stop = input.stop,
  disabled = false,
  error,
  renderMicrophone,
  renderAction,
  renderControls,
}: Props) => {
  const state = useSyncExternalStore(
    listener => {
      const subscription = input.state$.subscribe(listener);
      return () => subscription.unsubscribe();
    },
    () => input.state$.getValue()
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const [switching, setSwitching] = useState(false);
  const [actionError, setActionError] = useState('');
  const statusId = useId();
  const phase = state.input.phase;
  const preparing = phase === 'starting' || phase === 'loading';
  const running = phase === 'running';
  const waiting = phase === 'stopping';
  const run = async (action: () => Promise<unknown>) => {
    setActionError('');
    try {
      await action();
    } catch (error_) {
      setActionError(error_ instanceof Error ? error_.message : String(error_));
    }
  };
  const begin = () =>
    run(async () => {
      input.prepare();
      await start();
    });
  const action: AudioAction = {
    label: preparing
      ? 'Cancel'
      : running
        ? state.source === 'tab'
          ? 'Stop sharing'
          : 'Pause'
        : state.source === 'tab'
          ? 'Share tab'
          : state.source === 'clip'
            ? state.filename && !state.finished
              ? 'Play'
              : 'Choose file'
            : 'Start',
    secondary: preparing || running,
    disabled: disabled || switching || waiting,
    onClick: () => {
      if (preparing || running) void run(stop);
      else if (state.source === 'clip' && (!state.filename || state.finished))
        fileInput.current?.click();
      else void begin();
    },
  };
  const button = renderAction?.(action) ?? (
    <button
      type="button"
      className={styles.action}
      disabled={action.disabled}
      onClick={action.onClick}
    >
      {action.label}
    </button>
  );
  const sourceControls = (
    <>
      <div
        className={styles.level}
        role="img"
        aria-label={running ? 'Audio input active' : 'Audio input off'}
      >
        <div aria-hidden="true">
          {renderMicrophone?.({ active: running, level: state.level }) ?? (
            <MicrophoneIndicator active={running} level={state.level} />
          )}
        </div>
      </div>
      <SelectField
        label="Audio source"
        className={styles.select}
        disabled={disabled || switching}
        value={state.source}
        options={sources}
        onChange={source => {
          setSwitching(true);
          void run(async () => {
            try {
              await select(source);
            } finally {
              setSwitching(false);
            }
          });
        }}
      />
    </>
  );
  const status = `${state.source === 'microphone' ? 'Microphone' : state.source === 'clip' ? 'Clip' : 'Tab audio'} ${
    running ? 'active' : preparing ? 'starting' : 'ready'
  }`;
  return (
    <div className={styles.controls}>
      {renderControls ? (
        renderControls(sourceControls, button)
      ) : (
        <div className={styles.row}>
          {sourceControls}
          {button}
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="audio/*,video/*"
        hidden
        aria-label="Choose audio or video clip"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) {
            input.setFile(file);
            void begin();
          }
        }}
      />
      <p id={statusId} className={styles.status} role="status">
        {status}
      </p>
      {state.source === 'clip' && state.filename && (
        <p className={styles.clipInfo}>
          {state.filename} · {time(state.position)}
          {state.duration ? ` / ${time(state.duration)}` : ''}
          {state.finished ? ' · Complete' : ''}
          {!running && !preparing && !waiting && !state.finished && (
            <>
              {' '}
              ·{' '}
              <button
                type="button"
                className={styles.replace}
                onClick={() => fileInput.current?.click()}
              >
                Choose another clip
              </button>
            </>
          )}
        </p>
      )}
      {(state.input.error || actionError || error) && (
        <p className={styles.error} role="alert">
          {actionError || error || state.input.error?.message}
        </p>
      )}
    </div>
  );
};
