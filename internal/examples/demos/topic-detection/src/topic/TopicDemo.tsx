import { useId, useState, useSyncExternalStore, type ReactNode } from 'react';
import * as v from 'valibot';
import { TranscriptTurns } from '../ui/TranscriptTurns';
import { useTopicConnection } from './useTopicConnection';
import { titleSchema } from './model';
import styles from './topic.module.css';
import { topicDescription, topicSubtitle } from './copy';

type Props = Parameters<typeof useTopicConnection>[0] & {
  controls?: ReactNode;
  provisionalSources?: readonly { id: string; label: string; text: string }[];
  showIntroduction?: boolean;
  connectionHelp?: ReactNode;
  renderModelControls?: (controls: ReactNode) => ReactNode;
};

export const TopicDemo = (props: Props) => {
  const connection = useTopicConnection(props);
  return <TopicBody {...props} connection={connection} />;
};

const TopicBody = ({
  runtime,
  controls,
  provisionalSources,
  connect,
  listening,
  showIntroduction = true,
  connectionHelp,
  renderModelControls = controls => controls,
  connection,
}: Props & { connection: ReturnType<typeof useTopicConnection> }) => {
  const { topic, completed, current, provisional } = useSyncExternalStore(
    listener => {
      const subscription = runtime.state$.subscribe(listener);
      return () => subscription.unsubscribe();
    },
    () => runtime.state$.get()
  );
  const [edit, setEdit] = useState<{ text: string; basedOn: number | null }>();
  const [error, setError] = useState('');
  const inputId = useId();
  const failure =
    connection.admissionError ?? (topic.status === 'paused' ? topic.failure : undefined);
  const status = topic.confirmed
    ? topic.origin === 'manual'
      ? 'Your title is confirmed'
      : 'Topic confirmed'
    : connection.connecting
      ? 'Connecting topic detection…'
      : failure
        ? 'Automatic updates are paused'
        : topic.status === 'requesting'
          ? 'Updating topic…'
          : topic.status === 'waiting'
            ? 'Retrying topic detection…'
            : !topic.title
              ? listening
                ? 'Waiting for enough conversation'
                : ''
              : !listening
                ? 'Transcription paused'
                : 'Updating automatically';

  return (
    <section className={styles.demo} aria-label="Topic detection">
      {showIntroduction && (
        <header className={styles.intro}>
          <h1>Topic detection</h1>
          <p>{topicSubtitle}</p>
        </header>
      )}
      {controls && <div className={styles.toolbar}>{controls}</div>}
      <div className={styles.layout}>
        <div className={styles.topic}>
          {edit ? (
            <form
              onSubmit={event => {
                event.preventDefault();
                const parsed = v.safeParse(titleSchema, edit.text);
                if (!parsed.success) {
                  setError('Enter a topic of 1–160 characters.');
                  return;
                }
                runtime.topic.editAndConfirm(parsed.output, edit.basedOn);
                setEdit(undefined);
                setError('');
              }}
            >
              <label htmlFor={inputId}>Edit the conversation topic</label>
              <textarea
                id={inputId}
                autoFocus
                name="topic"
                maxLength={160}
                value={edit.text}
                aria-invalid={!!error}
                aria-describedby={`${inputId}-help`}
                onChange={event => {
                  setEdit({ ...edit, text: event.target.value });
                  setError('');
                }}
                onKeyDown={event => {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    setEdit(undefined);
                    setError('');
                  }
                }}
              />
              <p id={`${inputId}-help`} className={styles.hint}>
                Saving confirms your title and pauses automatic updates.
              </p>
              <div className={styles.actions}>
                <button className={styles.primary} type="submit">
                  Save and confirm
                </button>
                <button
                  className={styles.quiet}
                  type="button"
                  onClick={() => {
                    setEdit(undefined);
                    setError('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              {topic.title ? (
                <h2 className={styles.title}>{topic.title}</h2>
              ) : (
                <p className={styles.description}>{topicDescription}</p>
              )}
              {status && (
                <p className={styles.status} data-confirmed={topic.confirmed} role="status">
                  {status}
                </p>
              )}
              {topic.title && (
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={!topic.title}
                    onClick={() => {
                      setError('');
                      if (topic.confirmed) runtime.topic.resume();
                      else if (
                        topic.titleSequence !== null &&
                        !runtime.topic.confirm(topic.titleSequence)
                      )
                        setError('The topic just changed. Review it and confirm again.');
                    }}
                  >
                    {topic.confirmed ? 'Resume updates' : 'Confirm topic'}
                  </button>
                  <button
                    type="button"
                    disabled={!topic.title}
                    onClick={() => {
                      setEdit({ text: topic.title ?? '', basedOn: topic.titleSequence });
                      setError('');
                    }}
                  >
                    Edit
                  </button>
                </div>
              )}
            </>
          )}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          {renderModelControls(
            <div className={styles.model}>
              {failure && (
                <div role="alert">
                  <p className={styles.error}>{failure.message}</p>
                  {!failure.policy.terminal && (
                    <button type="button" onClick={connection.retry}>
                      Retry connection
                    </button>
                  )}
                </div>
              )}
              {!connect &&
                (connectionHelp ?? (
                  <p>No model connection is configured. You can still transcribe locally.</p>
                ))}
            </div>
          )}
        </div>
        <TranscriptTurns
          completed={completed}
          current={current}
          provisional={provisional}
          provisionalSources={provisionalSources}
        />
      </div>
    </section>
  );
};
