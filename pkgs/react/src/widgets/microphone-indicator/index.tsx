import type { CSSProperties } from 'react';
import { ShadowRootHost } from '../../shadow-root-host';
import { microphoneIndicatorStyles } from './styles';
import stylesheet from 'virtual:katakit-stylesheet';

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
  const inputLevel = active && Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  const response = Math.sqrt(inputLevel);
  const mic = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8" />
    </svg>
  );
  return (
    <ShadowRootHost
      as="span"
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
      <>
        <link rel="stylesheet" href={stylesheet} />
        <style>{microphoneIndicatorStyles}</style>
        <span
          className="indicator grid size-[var(--katakit-microphone-size,44px)] place-items-center rounded-full bg-[var(--color-paper-3,#f3f4f6)] text-[var(--color-muted,#667085)] shadow-[0_0_0_1px_var(--color-rule,#d0d5dd)] transition-shadow duration-90 ease-out motion-reduce:transition-none"
          data-recording={active}
          data-size={size}
          style={{ '--response': response } as CSSProperties}
        >
          {active ? (
            <span className="glyph relative inline-flex" aria-hidden="true">
              {mic}
              <span className="level absolute inset-0 text-[var(--color-accent,#2563eb)] transition-[clip-path] duration-90 ease-out motion-reduce:transition-none">
                {mic}
              </span>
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
      </>
    </ShadowRootHost>
  );
};
