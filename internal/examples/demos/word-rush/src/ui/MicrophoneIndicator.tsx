import type { CSSProperties } from 'react';
import styles from './MicrophoneIndicator.module.css';

/** Passive input feedback; the application owns its round action and capture lifecycle. */
export const MicrophoneIndicator = ({
  active,
  level = 0,
  size = 'default',
}: {
  active: boolean;
  level?: number;
  size?: 'default' | 'small';
}) => {
  const response = Math.sqrt(
    active && Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0
  );
  const glyph = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      {active ? (
        <>
          <rect x="9" y="2" width="6" height="12" rx="3" />
          <path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8" />
        </>
      ) : (
        <path d="M9 9v2a3 3 0 0 0 5.12 2.12M15 9.34V5a3 3 0 0 0-5.93-.65M5 10a7 7 0 0 0 12 4.9M19 10a7 7 0 0 1-.62 2.9M12 17v5m-4 0h8M2 2l20 20" />
      )}
    </svg>
  );
  return (
    <span
      className={styles.indicator}
      role="img"
      aria-label={active ? 'Microphone listening' : 'Microphone off'}
      data-recording={active}
      data-size={size}
      style={{ '--microphone-response': response } as CSSProperties}
    >
      <span className={styles.glyph}>
        {glyph}
        {active && <span className={styles.level}>{glyph}</span>}
      </span>
    </span>
  );
};
