import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AudioCaptureControls } from '@katakit/react';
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
  /** Gallery supplies the consent-aware outer Start/Pause button. */
  renderAction?: (action: AudioAction) => ReactNode;
  renderControls?: (sourceControls: ReactNode, action: ReactNode) => ReactNode;
  /** Default true; false selects a source and waits for the outer capture action. */
  startOnSelect?: boolean;
  /** Gallery records consent when an option itself begins a new capture. */
  onStartSelection?: (label: string) => void;
  /** Standalone host uses the public single-source widget; gallery retains its consent-aware view. */
  publicWidget?: boolean;
};

const sources: readonly { value: AudioSource; label: string; description: string }[] = [
  {
    value: 'microphone',
    label: 'Microphone',
    description:
      'Speak live through your microphone. Starting capture requests browser permission and begins transcription. Pause stops listening; Start resumes.',
  },
  {
    value: 'tab',
    label: 'Tab audio',
    description:
      'Share a browser tab playing speech, such as a video or livestream. Choose the tab and enable Share tab audio in the browser picker. Cancelling the picker keeps your current source.',
  },
  {
    value: 'clip',
    label: 'Uploaded clip',
    description:
      'Choose an audio or video file from your device. It plays aloud while transcribing at playback speed; Pause and Play continue from your position. The file stays on your device.',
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
  startOnSelect = true,
  onStartSelection,
  publicWidget = false,
}: Props) => {
  const state = useSyncExternalStore(
    listener => {
      const subscription = input.state$.subscribe(listener);
      return () => subscription.unsubscribe();
    },
    () => input.state$.getValue()
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const fileStarts = useRef(true);
  const [selected, setSelected] = useState<AudioSource | null>(null);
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
  const needsChoice =
    !preparing &&
    !running &&
    ((startOnSelect && state.source === 'tab') ||
      (state.source === 'clip' && (!state.filename || state.finished)));
  const action: AudioAction = {
    label: preparing
      ? 'Cancel'
      : running
        ? state.source === 'tab'
          ? 'Stop sharing'
          : 'Pause'
        : state.source === 'clip'
          ? 'Play'
          : 'Start',
    secondary: preparing || running,
    disabled: disabled || switching || waiting,
    onClick: () => {
      if (preparing || running) void run(stop);
      else void begin();
    },
  };
  const button =
    !selected || needsChoice
      ? null
      : (renderAction?.(action) ?? (
          <button
            type="button"
            className={styles.action}
            disabled={action.disabled}
            onClick={action.onClick}
          >
            {action.label}
          </button>
        ));
  const changeSource = (source: AudioSource, { start: shouldStart }: { start: boolean }) => {
    if (source === 'clip') {
      fileStarts.current = shouldStart;
      if (shouldStart) onStartSelection?.('Upload file');
      fileInput.current?.click(); // The chooser must open in this option's click.
      return;
    }
    if (shouldStart) onStartSelection?.(source === 'tab' ? 'Choose tab' : 'Start');
    // Request the tab before awaiting the old source's stop/drain boundary.
    let tab: ReturnType<AudioInput['requestTab']> | undefined;
    try {
      tab = source === 'tab' && shouldStart ? input.requestTab() : undefined;
    } catch (error_) {
      setActionError(error_ instanceof Error ? error_.message : String(error_));
      return;
    }
    setSwitching(true);
    void run(async () => {
      let used = false;
      try {
        try {
          await tab?.ready;
        } catch (error_) {
          if (
            error_ instanceof DOMException &&
            ['NotAllowedError', 'AbortError'].includes(error_.name)
          )
            return; // A cancelled chooser does not alter the old source.
          throw error_;
        }
        await select(source);
        tab?.use();
        used = !!tab;
        setSelected(source);
        if (shouldStart) {
          if (!tab) input.prepare();
          await start();
        }
      } finally {
        if (tab && !used) await tab.release();
        setSwitching(false);
      }
    });
  };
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
        label="Choose audio source"
        className={styles.select}
        disabled={disabled || switching}
        value={selected}
        options={sources}
        startOnSelect={startOnSelect}
        onChange={changeSource}
      />
    </>
  );
  const status = `${state.source === 'microphone' ? 'Microphone' : state.source === 'clip' ? 'Clip' : 'Tab audio'} ${
    running ? 'active' : preparing ? 'starting' : 'ready'
  }`;
  return (
    <div className={styles.controls}>
      {publicWidget ? (
        <AudioCaptureControls
          mode="single-source"
          sources={sources}
          sourceLabel="Choose audio source"
          value={selected}
          startOnSelect={startOnSelect}
          onSourceChange={changeSource}
          active={running}
          level={state.level}
          buttonText={action.label}
          status={status}
          onToggle={action.onClick}
          disabled={action.disabled}
          error={actionError || error || state.input.error?.message}
        />
      ) : renderControls ? (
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
            setSwitching(true);
            void run(async () => {
              try {
                await select('clip');
                input.setFile(file);
                setSelected('clip');
                if (fileStarts.current) {
                  input.prepare();
                  await start();
                }
              } finally {
                setSwitching(false);
              }
            });
          }
        }}
      />
      {!publicWidget && (
        <p id={statusId} className={styles.status} role="status">
          {status}
        </p>
      )}
      {state.source === 'clip' && state.filename && (
        <p className={styles.clipInfo}>
          {state.filename} · {time(state.position)}
          {state.duration ? ` / ${time(state.duration)}` : ''}
          {state.finished ? ' · Complete' : ''}
        </p>
      )}
      {!publicWidget && (state.input.error || actionError || error) && (
        <p className={styles.error} role="alert">
          {actionError || error || state.input.error?.message}
        </p>
      )}
    </div>
  );
};
