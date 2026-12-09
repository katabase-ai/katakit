import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { audioSourcePickerStyles } from './styles';

export type AudioSourcePickerOption<Value extends string = string> = {
  value: Value;
  label: string;
  /** Shown beside the options on hover or keyboard preview; never triggers selection. */
  description: string;
};

/** Controlled source selection. The host owns capture, permission, consent, and source switching. */
export type AudioSourcePickerProps<Value extends string = string> = {
  label: string;
  value: Value;
  /** At least one option; values must be unique and `value` must match an option. */
  options: readonly AudioSourcePickerOption<Value>[];
  disabled?: boolean;
  className?: string;
  /** Called only when an option is chosen, not while its description is previewed. */
  onChange: (value: Value) => void;
};

/** Choose one audio source with a descriptive preview, without starting capture. */
export const AudioSourcePicker = <Value extends string>({
  label,
  value,
  options,
  disabled = false,
  className,
  onChange,
}: AudioSourcePickerProps<Value>) => {
  if (!options.length) throw new Error('AudioSourcePicker requires at least one option');
  if (!options.some(option => option.value === value))
    throw new Error('AudioSourcePicker value must match an option');

  const id = useId();
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const host = useRef<HTMLDivElement | null>(null);
  const anchor = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(value);
  const [position, setPosition] = useState({ left: 0, above: false });
  const current = options.find(option => option.value === preview) ?? options[0]!;
  const selected = options.find(option => option.value === value)!;
  const expanded = open && !disabled;
  const setHost = useCallback((node: HTMLDivElement | null) => {
    host.current = node;
    if (node) setRoot(node.shadowRoot ?? node.attachShadow({ mode: 'open' }));
  }, []);
  const commit = (next: Value) => {
    setOpen(false);
    trigger.current?.focus();
    if (next !== value) onChange(next);
  };
  const move = (direction: number) => {
    const index = options.findIndex(option => option.value === current.value);
    setPreview(options[(index + direction + options.length) % options.length]!.value);
  };

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent | FocusEvent) => {
      if (!event.composedPath().includes(host.current!)) setOpen(false);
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
      const bounds = anchor.current!.getBoundingClientRect();
      const panel = card.current!.getBoundingClientRect();
      setPosition({
        left: Math.max(
          16 - bounds.left,
          Math.min(0, window.innerWidth - 16 - bounds.left - panel.width)
        ),
        above:
          bounds.bottom + panel.height + 8 > window.innerHeight && bounds.top > panel.height + 8,
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [expanded, current.description, root]);

  return (
    <div ref={setHost} className={className} data-katakit-audio-source-picker="">
      {root &&
        createPortal(
          <>
            <style>{audioSourcePickerStyles}</style>
            <div
              ref={anchor}
              className="field"
              onKeyDown={event => {
                if (event.key === 'Escape' && expanded) {
                  event.preventDefault();
                  setOpen(false);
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
                aria-activedescendant={
                  expanded
                    ? `${id}-${options.findIndex(option => option.value === current.value)}`
                    : undefined
                }
                className="trigger"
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
                    commit(current.value);
                  } else if (expanded && event.key.length === 1) {
                    const match = options.find(option =>
                      option.label.toLowerCase().startsWith(event.key.toLowerCase())
                    );
                    if (match) setPreview(match.value);
                  }
                }}
              >
                {selected.label}
                <span className="caret" aria-hidden="true" />
              </button>
              {expanded && (
                <div
                  ref={card}
                  className="card"
                  style={{ left: position.left }}
                  data-above={position.above}
                >
                  <div id={id} className="options" role="listbox" aria-label={label}>
                    {options.map((option, index) => (
                      <button
                        key={option.value}
                        id={`${id}-${index}`}
                        type="button"
                        role="option"
                        aria-label={option.label}
                        aria-selected={option.value === value}
                        aria-describedby={`${id}-${index}-description`}
                        className="option"
                        data-preview={option.value === current.value}
                        onPointerEnter={() => setPreview(option.value)}
                        onFocus={() => setPreview(option.value)}
                        onClick={() => commit(option.value)}
                      >
                        {option.label}
                        <span id={`${id}-${index}-description`} className="sr-only">
                          {option.description}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="description">
                    <strong>{current.label}</strong>
                    <p>{current.description}</p>
                  </div>
                </div>
              )}
            </div>
          </>,
          root
        )}
    </div>
  );
};
