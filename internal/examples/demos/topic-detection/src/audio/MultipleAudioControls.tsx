import { useRef, useState, useSyncExternalStore } from 'react';
import { MicrophoneIndicator } from '@katakit/react';
import { SelectField } from '../ui/SelectField';
import {
  SourceInstance,
  type AudioCaptureInstance,
  type AudioCaptureInstanceAction,
} from '../ui/SourceInstance';
import type { AudioSource } from './createAudioInput';
import type { MultipleAudioInput } from './createMultipleAudioInput';
import styles from './audio.module.css';

const sources = [
  {
    value: 'microphone',
    label: 'Microphone',
    description:
      'Add another live microphone. Starting requests browser permission; Pause stops listening without removing other sources.',
  },
  {
    value: 'tab',
    label: 'Tab audio',
    description:
      'Share a tab playing speech. Enable Share tab audio in the browser picker. Ignore stops transcription but keeps this tab shared; Remove ends sharing.',
  },
  {
    value: 'clip',
    label: 'Uploaded clip',
    description:
      'Choose a file from your device. Each clip plays and transcribes independently at playback speed; the file stays on your device.',
  },
] as const;

export const MultipleAudioControls = ({
  owner,
  disabled = false,
}: {
  owner: MultipleAudioInput;
  disabled?: boolean;
}) => {
  const state = useSyncExternalStore(
    listener => {
      const subscription = owner.state$.subscribe(listener);
      return () => subscription.unsubscribe();
    },
    () => owner.state$.value
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const fileStarts = useRef(true);
  const [startOnAdd, setStartOnAdd] = useState(true);
  const instances: AudioCaptureInstance<AudioSource>[] = state.instances.map(instance => {
    const { phase, error } = instance.state.input;
    const running = phase === 'running';
    const preparing = phase === 'starting' || phase === 'loading';
    const busy = instance.removing || phase === 'stopping';
    const status = instance.removing
      ? 'Removing…'
      : instance.requesting
        ? 'Choosing tab…'
        : instance.ignored
          ? 'Ignored — tab still shared'
          : preparing
            ? 'Starting…'
            : running
              ? 'Transcribing'
              : instance.source === 'tab' && !instance.shared
                ? 'Not shared yet'
                : instance.state.finished
                  ? 'Complete'
                  : phase === 'error'
                    ? 'Unavailable'
                    : instance.source === 'clip' && instance.state.position
                      ? 'Paused'
                      : 'Ready';
    const primary: AudioCaptureInstanceAction = instance.requesting
      ? { label: 'Cancel', icon: 'pause', onClick: () => owner.stop(instance.id) }
      : instance.source === 'tab' && instance.shared
        ? {
            label: instance.ignored ? 'Resume' : 'Ignore',
            icon: instance.ignored ? 'volume-2' : 'volume-x',
            onClick: () => owner.ignore(instance.id),
          }
        : preparing
          ? { label: 'Cancel', icon: 'pause', onClick: () => owner.stop(instance.id) }
          : running
            ? { label: 'Pause', icon: 'pause', onClick: () => owner.stop(instance.id) }
            : {
                label: instance.source === 'clip' ? 'Play' : 'Start',
                icon: instance.source === 'clip' ? 'play' : 'mic',
                onClick: () => owner.start(instance.id),
              };
    return {
      id: instance.id,
      source: instance.source,
      label: instance.label,
      status,
      active: running,
      ignored: instance.ignored,
      level: instance.state.level,
      error: instance.error ?? error?.message,
      actions: [
        { ...primary, disabled: busy },
        {
          label: 'Remove',
          icon: 'trash',
          destructive: true,
          disabled: instance.removing,
          onClick: () => owner.remove(instance.id),
        },
      ],
    };
  });
  return (
    <>
      <label className={styles.modeLabel}>
        <input
          type="checkbox"
          checked={startOnAdd}
          onChange={event => setStartOnAdd(event.target.checked)}
        />
        Start on add
      </label>
      <div className={styles.multiControls}>
        <ul className={styles.sourceList} aria-label="Audio sources">
          {instances.length ? (
            instances.map(instance => (
              <SourceInstance key={instance.id} instance={instance} disabled={disabled} />
            ))
          ) : (
            <li className={styles.emptyIndicator} role="status" aria-label="No audio sources added">
              <span aria-hidden="true">
                <MicrophoneIndicator active={false} />
              </span>
            </li>
          )}
        </ul>
        <SelectField
          label="Add audio source"
          className={styles.select}
          options={sources}
          value={null}
          startOnSelect={startOnAdd}
          disabled={disabled}
          onChange={(source, { start }) => {
            if (source === 'clip') {
              fileStarts.current = start;
              fileInput.current?.click(); // File chooser must open in the activation gesture.
            } else owner.add(source, start);
          }}
        />
      </div>
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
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
          if (file) owner.addClip(file, fileStarts.current);
        }}
      />
    </>
  );
};
