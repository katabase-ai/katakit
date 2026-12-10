import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MicrophoneIndicator } from '../microphone-indicator';

/** A host action for one captured source. The callback must perform any browser gesture synchronously. */
export type AudioCaptureInstanceAction = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** Marks a removal or other destructive action in the menu. */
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
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [menuLeft, setMenuLeft] = useState(0);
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
      const panel = menu.current!.getBoundingClientRect();
      setMenuLeft(
        Math.max(
          16 - anchor.left,
          Math.min(anchor.width - panel.width, window.innerWidth - 16 - anchor.left - panel.width)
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
  }, [expanded, instance.actions.length]);
  const focusAction = (index: number) => {
    const actions = [
      ...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
    ].filter(button => !button.disabled);
    actions[(index + actions.length) % actions.length]?.focus();
  };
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
        aria-label={`${instance.label}, ${instance.status}, controls`}
        aria-haspopup="menu"
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        disabled={disabled}
        onClick={() => setOpen(!expanded)}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!expanded) setOpen(true);
            requestAnimationFrame(() => focusAction(event.key === 'ArrowUp' ? -1 : 0));
          }
        }}
      >
        <span aria-hidden="true">
          <MicrophoneIndicator
            active={instance.active && !instance.ignored}
            level={instance.level}
            size="small"
          />
        </span>
        <span className="source-text">
          <strong>{instance.label}</strong>
          <span>{instance.status}</span>
        </span>
        <span className="source-caret" aria-hidden="true" />
      </button>
      {expanded && (
        <div
          ref={menu}
          id={id}
          className="source-menu"
          role="menu"
          aria-label={`${instance.label} controls`}
          data-above={above}
          style={{ left: menuLeft }}
          onKeyDown={event => {
            const buttons = [
              ...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
            ].filter(button => !button.disabled);
            const index = buttons.indexOf(
              menu.current?.getRootNode() instanceof ShadowRoot
                ? ((menu.current.getRootNode() as ShadowRoot).activeElement as HTMLButtonElement)
                : (document.activeElement as HTMLButtonElement)
            );
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
              trigger.current?.focus();
            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              focusAction(index + (event.key === 'ArrowDown' ? 1 : -1));
            } else if (event.key === 'Home' || event.key === 'End') {
              event.preventDefault();
              focusAction(event.key === 'Home' ? 0 : -1);
            }
          }}
        >
          {instance.actions.map((action, index) => (
            <button
              key={index}
              type="button"
              role="menuitem"
              className="source-menu-action"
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
      )}
      {instance.error && (
        <p role="alert" className="source-error">
          {instance.error}
        </p>
      )}
    </li>
  );
};
