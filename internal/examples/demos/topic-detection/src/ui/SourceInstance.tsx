import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { MicrophoneIndicator } from '@katakit/react';
import styles from './sourceInstance.module.css';

/** Lucide glyph for a source action; supply one for actions with custom labels. */
export type AudioCaptureActionIcon =
  | 'play'
  | 'pause'
  | 'mic'
  | 'mic-off'
  | 'volume-2'
  | 'volume-x'
  | 'trash'
  | 'circle-question-mark';

/** A host action for one captured source. The callback must perform any browser gesture synchronously. */
export type AudioCaptureInstanceAction = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** Marks a removal or other destructive action in the card. */
  destructive?: boolean;
  /** Icon shown instead of the label. Known English action labels have matching defaults. */
  icon?: AudioCaptureActionIcon;
};

/** A captured source instance, distinct from a selectable source type. IDs must be stable and unique. */
export type AudioCaptureInstance<Value extends string = string> = {
  id: string;
  source: Value;
  label: string;
  /** Host-supplied state, e.g. Playing, Paused, or Ignored — tab still shared. */
  status: string;
  /** Whether this instance currently contributes audio to the host. */
  active: boolean;
  /** Visual state for an ignored tab. The host must keep the grant and gate its audio. */
  ignored?: boolean;
  /** Whether this source is being transcribed; defaults to active and not ignored. */
  transcribing?: boolean;
  level?: number;
  error?: string;
  actions: readonly AudioCaptureInstanceAction[];
};

const defaultIcons: Record<string, AudioCaptureActionIcon> = {
  Start: 'mic',
  Pause: 'pause',
  Play: 'play',
  Ignore: 'volume-x',
  Resume: 'volume-2',
  Remove: 'trash',
};

const ActionIcon = ({ name }: { name: AudioCaptureActionIcon }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {name === 'play' ? (
      <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
    ) : name === 'pause' ? (
      <>
        <rect width="5" height="18" x="14" y="3" rx="1" />
        <rect width="5" height="18" x="5" y="3" rx="1" />
      </>
    ) : name === 'mic' ? (
      <>
        <path d="M12 19v3m7-12v2a7 7 0 0 1-14 0v-2" />
        <rect width="6" height="13" x="9" y="2" rx="3" />
      </>
    ) : name === 'mic-off' ? (
      <>
        <path d="M12 19v3m3-12.66V5a3 3 0 0 0-5.68-1.33m7.63 13.28A7 7 0 0 1 5 12v-2m13.89 3.23A7 7 0 0 0 19 12v-2M2 2l20 20" />
        <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
      </>
    ) : name === 'volume-2' ? (
      <path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298zM16 9a5 5 0 0 1 0 6m3.364 3.364a9 9 0 0 0 0-12.728" />
    ) : name === 'volume-x' ? (
      <path d="M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 0 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298zm5.5 9.798l5-5m-5 0l5 5" />
    ) : name === 'trash' ? (
      <path d="M10 11v6m4-6v6m5-11v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    ) : (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5m0 4h.01" />
      </>
    )}
  </svg>
);

export const SourceInstance = <Value extends string>({
  instance,
  disabled,
}: {
  instance: AudioCaptureInstance<Value>;
  disabled?: boolean;
}) => {
  const id = useId();
  const container = useRef<HTMLLIElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [cardLeft, setCardLeft] = useState(0);
  const [caretLeft, setCaretLeft] = useState(26);
  const expanded = open && !disabled;
  const transcribing = instance.transcribing ?? (instance.active && !instance.ignored);
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent | FocusEvent) => {
      if (!event.composedPath().includes(container.current!)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [expanded]);
  useLayoutEffect(() => {
    if (!expanded) return;
    const place = () => {
      const anchor = container.current!.getBoundingClientRect();
      const panel = card.current!.getBoundingClientRect();
      const left = Math.max(
        16 - anchor.left,
        Math.min(0, window.innerWidth - 16 - anchor.left - panel.width)
      );
      setCardLeft(left);
      const button = trigger.current!.getBoundingClientRect();
      setCaretLeft(
        Math.max(
          16,
          Math.min(panel.width - 16, button.left + button.width / 2 - anchor.left - left)
        )
      );
      setAbove(
        anchor.bottom + panel.height + 8 > window.innerHeight && anchor.top > panel.height + 8
      );
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [expanded, instance.actions.length, instance.error, instance.label, instance.status]);
  return (
    <li
      ref={container}
      className={styles.instance}
      data-source-id={instance.id}
      data-ignored={!!instance.ignored}
    >
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={`${instance.label}, ${instance.status}${instance.error ? ', error' : ''}, controls`}
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        disabled={disabled}
        onClick={() => setOpen(!expanded)}
      >
        <span aria-hidden="true">
          <MicrophoneIndicator
            active={instance.active && !instance.ignored}
            level={instance.level}
          />
        </span>
        {instance.error && (
          <span className={styles.errorMarker} aria-hidden="true">
            !
          </span>
        )}
      </button>
      {expanded && (
        <div
          ref={card}
          id={id}
          className={styles.card}
          role="group"
          aria-label={`${instance.label} controls`}
          data-above={above}
          style={{ left: cardLeft, '--caret-left': `${caretLeft}px` } as CSSProperties}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
              trigger.current?.focus();
            }
          }}
        >
          <strong className={styles.name}>{instance.label}</strong>
          <span
            className={styles.activity}
            data-transcribing={transcribing}
            role="img"
            aria-label={transcribing ? 'Transcribing' : 'Not Transcribing'}
            tabIndex={0}
          >
            <span className={styles.activityDot} aria-hidden="true" />
            <span className={styles.activityTooltip} aria-hidden="true">
              {transcribing ? 'Transcribing' : 'Not Transcribing'}
            </span>
          </span>
          {(!transcribing || instance.status !== 'Transcribing') && (
            <span className={styles.status}>{instance.status}</span>
          )}
          <div className={styles.actions}>
            {instance.actions.map((action, index) => (
              <span className={styles.actionWrap} key={index}>
                <button
                  type="button"
                  className={styles.action}
                  aria-label={action.label}
                  data-destructive={!!action.destructive}
                  disabled={action.disabled}
                  onClick={() => {
                    action.onClick();
                    setOpen(false);
                    trigger.current?.focus();
                  }}
                >
                  <ActionIcon
                    name={
                      action.icon ??
                      defaultIcons[action.label] ??
                      (action.destructive ? 'trash' : 'circle-question-mark')
                    }
                  />
                </button>
                <span className={styles.actionTooltip} aria-hidden="true">
                  {action.label}
                </span>
              </span>
            ))}
          </div>
          {instance.error && <p className={styles.error}>{instance.error}</p>}
        </div>
      )}
      {instance.error && (
        <span role="alert" className={styles.visuallyHidden}>
          {instance.label}: {instance.error}
        </span>
      )}
    </li>
  );
};
