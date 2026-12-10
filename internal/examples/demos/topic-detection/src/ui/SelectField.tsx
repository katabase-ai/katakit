import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import styles from './selectField.module.css';

type Option<Value extends string> = { value: Value; label: string; description: string };

/** One selected source; previews never change capture or accept consent. */
export const SelectField = <Value extends string>({
  label,
  className = '',
  disabled = false,
  value,
  options,
  onChange,
  renderAction,
}: {
  label: string;
  className?: string;
  disabled?: boolean;
  value: Value;
  options: readonly Option<Value>[];
  onChange: (value: Value) => void;
  /** The host renders its selected-source action (including gallery consent) in the card. */
  renderAction?: (value: Value, selected: boolean, dismiss: () => void) => ReactNode;
}) => {
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(value);
  const [position, setPosition] = useState({ left: 0, above: false });
  const current = options.find(option => option.value === preview) ?? options[0]!;
  const selected = options.find(option => option.value === value) ?? options[0]!;
  const expanded = open && !disabled;
  const dismiss = () => setOpen(false);
  const commit = (next: Value) => {
    setOpen(false);
    trigger.current?.focus();
    if (next !== value) onChange(next);
  };
  const move = (direction: number) => {
    const index = options.findIndex(option => option.value === preview);
    setPreview(options[(index + direction + options.length) % options.length]!.value);
  };

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent | FocusEvent) => {
      if (!field.current?.contains(event.target as Node)) dismiss();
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
      const anchor = field.current!.getBoundingClientRect();
      const panel = card.current!.getBoundingClientRect();
      setPosition({
        left: Math.max(
          16 - anchor.left,
          Math.min(0, window.innerWidth - 16 - anchor.left - panel.width)
        ),
        above:
          anchor.bottom + panel.height + 8 > window.innerHeight && anchor.top > panel.height + 8,
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [expanded, current.description]);

  return (
    <div
      ref={field}
      className={`${styles.field} ${className}`}
      onKeyDown={event => {
        if (event.key === 'Escape' && expanded) {
          event.preventDefault();
          dismiss();
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        aria-activedescendant={expanded ? `${id}-${preview}` : undefined}
        className={`site-select ${styles.trigger}`}
        disabled={disabled}
        onClick={() => {
          setPreview(value);
          setOpen(!expanded);
        }}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (expanded) move(event.key === 'ArrowDown' ? 1 : -1);
            else {
              setPreview(value);
              setOpen(true);
            }
          } else if (expanded && event.key === 'Home') {
            event.preventDefault();
            setPreview(options[0]!.value);
          } else if (expanded && event.key === 'End') {
            event.preventDefault();
            setPreview(options.at(-1)!.value);
          } else if (expanded && event.key === 'Enter') {
            event.preventDefault();
            commit(preview);
          } else if (expanded && event.key.length === 1) {
            const match = options.find(option =>
              option.label.toLowerCase().startsWith(event.key.toLowerCase())
            );
            if (match) setPreview(match.value);
          }
        }}
      >
        {selected.label}
        <span className={styles.caret} aria-hidden="true" />
      </button>
      {expanded && (
        <div
          ref={card}
          className={styles.card}
          style={{ left: position.left }}
          data-above={position.above}
        >
          <div id={id} className={styles.options} role="listbox" aria-label={label}>
            {options.map(option => (
              <button
                key={option.value}
                id={`${id}-${option.value}`}
                type="button"
                role="option"
                aria-label={option.label}
                aria-selected={option.value === value}
                aria-describedby={`${id}-${option.value}-description`}
                className={styles.option}
                data-preview={option.value === current.value}
                onPointerEnter={() => setPreview(option.value)}
                onFocus={() => setPreview(option.value)}
                onClick={() => commit(option.value)}
              >
                {option.label}
                <span id={`${id}-${option.value}-description`} className={styles.srOnly}>
                  {option.description}
                </span>
              </button>
            ))}
          </div>
          <div className={styles.description}>
            <strong>{current.label}</strong>
            <p>{current.description}</p>
            {renderAction?.(current.value, current.value === value, dismiss)}
          </div>
        </div>
      )}
    </div>
  );
};
