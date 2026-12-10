import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MicrophoneIndicator } from '../microphone-indicator';

/** A host action for one captured source. The callback must perform any browser gesture synchronously. */
export type AudioCaptureInstanceAction = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** Marks a removal or other destructive action in the card. */
  destructive?: boolean;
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
  level?: number;
  error?: string;
  actions: readonly AudioCaptureInstanceAction[];
};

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
  const expanded = open && !disabled;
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
      setCardLeft(
        Math.max(16 - anchor.left, Math.min(0, window.innerWidth - 16 - anchor.left - panel.width))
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
      className="source-instance"
      data-source-id={instance.id}
      data-ignored={!!instance.ignored}
    >
      <button
        ref={trigger}
        type="button"
        className="source-trigger"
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
          <span className="source-error-marker" aria-hidden="true">
            !
          </span>
        )}
      </button>
      {expanded && (
        <div
          ref={card}
          id={id}
          className="source-card"
          role="group"
          aria-label={`${instance.label} controls`}
          data-above={above}
          style={{ left: cardLeft }}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
              trigger.current?.focus();
            }
          }}
        >
          <strong className="source-card-name">{instance.label}</strong>
          <span className="source-card-status">{instance.status}</span>
          <div className="source-card-actions">
            {instance.actions.map((action, index) => (
              <button
                key={index}
                type="button"
                className="source-card-action"
                data-destructive={!!action.destructive}
                disabled={action.disabled}
                onClick={() => {
                  action.onClick();
                  setOpen(false);
                  trigger.current?.focus();
                }}
              >
                {action.label}
              </button>
            ))}
          </div>
          {instance.error && <p className="source-error">{instance.error}</p>}
        </div>
      )}
      {instance.error && (
        <span role="alert" className="source-visually-hidden">
          {instance.label}: {instance.error}
        </span>
      )}
    </li>
  );
};
