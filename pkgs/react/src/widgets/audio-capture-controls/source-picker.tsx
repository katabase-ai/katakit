import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { audioSourcePickerStyles } from './source-picker-styles';

export type AudioCaptureSourceOption<Value extends string = string> = {
  value: Value;
  label: string;
  /** Shown beside the options on hover or keyboard preview; never triggers selection. */
  description: string;
  /** Optional host-wired action in this source's card, available only when selected. */
  action?: { label: string; onClick: () => void; disabled?: boolean };
};

type SourcePickerProps<Value extends string> = {
  label: string;
  options: readonly AudioCaptureSourceOption<Value>[];
  disabled?: boolean;
  className?: string;
} & (
  | { mode: 'single'; value: Value; onChange: (value: Value) => void }
  | { mode: 'multiple'; values: readonly Value[]; onChange: (values: Value[]) => void }
);

/** Selection UI inside capture controls; it never starts capture. */
export const SourcePicker = <Value extends string>(props: SourcePickerProps<Value>) => {
  const { label, options, disabled = false, className } = props;
  if (!options.length) throw new Error('AudioCaptureControls requires at least one source');
  if (new Set(options.map(option => option.value)).size !== options.length)
    throw new Error('AudioCaptureControls source values must be unique');
  if (props.mode === 'single' && !options.some(option => option.value === props.value))
    throw new Error('AudioCaptureControls selected source must match an option');
  if (
    props.mode === 'multiple' &&
    props.values.some(value => !options.some(o => o.value === value))
  )
    throw new Error('AudioCaptureControls selected sources must match options');
  if (props.mode === 'multiple' && new Set(props.values).size !== props.values.length)
    throw new Error('AudioCaptureControls selected sources must be unique');

  const id = useId();
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const host = useRef<HTMLDivElement | null>(null);
  const anchor = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<Value>(
    props.mode === 'single' ? props.value : (props.values[0] ?? options[0]!.value)
  );
  const [position, setPosition] = useState({ left: 0, above: false });
  const current = options.find(option => option.value === preview) ?? options[0]!;
  const selected = (value: Value) =>
    props.mode === 'single' ? props.value === value : props.values.includes(value);
  const selectionText =
    props.mode === 'single'
      ? options.find(option => option.value === props.value)!.label
      : props.values.length === 0
        ? 'Choose audio sources'
        : props.values.length === 1
          ? options.find(option => option.value === props.values[0])!.label
          : `${props.values.length} sources selected`;
  const expanded = open && !disabled;
  const setHost = useCallback((node: HTMLDivElement | null) => {
    host.current = node;
    if (node) setRoot(node.shadowRoot ?? node.attachShadow({ mode: 'open' }));
  }, []);
  const commit = (next: Value) => {
    if (props.mode === 'multiple') {
      props.onChange(
        selected(next) ? props.values.filter(value => value !== next) : [...props.values, next]
      );
      return;
    }
    setOpen(false);
    trigger.current?.focus();
    if (next !== props.value) props.onChange(next);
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
    <div ref={setHost} className={className} data-katakit-source-picker="">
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
                  setPreview(
                    props.mode === 'single' ? props.value : (props.values[0] ?? options[0]!.value)
                  );
                  setOpen(!expanded);
                }}
                onKeyDown={event => {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    if (expanded) move(event.key === 'ArrowDown' ? 1 : -1);
                    else {
                      setPreview(
                        props.mode === 'single'
                          ? props.value
                          : (props.values[0] ?? options[0]!.value)
                      );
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
                {selectionText}
                <span className="caret" aria-hidden="true" />
              </button>
              {expanded && (
                <div
                  ref={card}
                  className="card"
                  style={{ left: position.left }}
                  data-above={position.above}
                >
                  <div
                    id={id}
                    className="options"
                    role="listbox"
                    aria-label={label}
                    aria-multiselectable={props.mode === 'multiple' || undefined}
                  >
                    {options.map((option, index) => (
                      <button
                        key={option.value}
                        id={`${id}-${index}`}
                        type="button"
                        role="option"
                        aria-label={option.label}
                        aria-selected={selected(option.value)}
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
                    {current.action && (
                      <button
                        type="button"
                        className="source-action"
                        disabled={disabled || current.action.disabled || !selected(current.value)}
                        onClick={() => {
                          current.action?.onClick();
                          setOpen(false);
                        }}
                      >
                        {current.action.label}
                      </button>
                    )}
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
