import { useCallback, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { microphoneIndicatorStyles } from './styles';

/** Passive microphone display. The host supplies capture state and a normalized audio level. */
export type MicrophoneIndicatorProps = {
  active: boolean;
  /** Audio level between 0 and 1. Out-of-range and non-finite values are clamped or ignored. */
  level?: number;
  /** Medium (44px) by default; `default` remains an alias for medium. */
  size?: 'large' | 'medium' | 'small' | 'tiny' | 'default';
  /** Accessible name for the active state. */
  activeLabel?: string;
  /** Accessible name for the inactive state. */
  inactiveLabel?: string;
};

/** Render a microphone meter in isolated styles, without acquiring audio or managing permissions. */
export const MicrophoneIndicator = ({
  active,
  level = 0,
  size = 'default',
  activeLabel = 'Microphone listening',
  inactiveLabel = 'Microphone off',
}: MicrophoneIndicatorProps) => {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const host = useCallback((node: HTMLSpanElement | null) => {
    if (node) setRoot(node.shadowRoot ?? node.attachShadow({ mode: 'open' }));
  }, []);
  const inputLevel = active && Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  const response = Math.sqrt(inputLevel);
  const mic = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8" />
    </svg>
  );
  return (
    <span
      ref={host}
      role="img"
      aria-label={active ? activeLabel : inactiveLabel}
      data-katakit-microphone-indicator=""
      data-recording={active}
      data-size={size}
      style={
        {
          '--microphone-level': inputLevel,
          '--microphone-response': response,
        } as CSSProperties
      }
    >
      {root &&
        createPortal(
          <>
            <style>{microphoneIndicatorStyles}</style>
            <span
              className="indicator"
              data-recording={active}
              data-size={size}
              style={{ '--response': response } as CSSProperties}
            >
              {active ? (
                <span className="glyph" aria-hidden="true">
                  {mic}
                  <span className="level">{mic}</span>
                </span>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M9 9v2a3 3 0 0 0 5.12 2.12M15 9.34V5a3 3 0 0 0-5.93-.65M5 10a7 7 0 0 0 12 4.9M19 10a7 7 0 0 1-.62 2.9M12 17v5m-4 0h8M2 2l20 20" />
                </svg>
              )}
            </span>
          </>,
          root
        )}
    </span>
  );
};
