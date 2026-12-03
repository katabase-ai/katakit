import { useContext, useEffect, useId, useRef, useState } from 'react';
import { useGallerySpeech } from './GallerySpeechProvider';
import { GalleryModelContext } from './galleryModel';
import { CircleAlert, Settings } from 'lucide-react';
import { GalleryAccountButton } from './GalleryAccountButton';
import { GalleryTokenCounter, GalleryUsageMeter, galleryUsagePercent } from './GalleryUsageMeter';
import { GalleryTooltipButton } from './GalleryTooltip';
import './galleryFooterControls.css';

const GalleryExhaustedButton = ({ waitlistUrl }: { waitlistUrl?: string }) => {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent | KeyboardEvent) => {
      if (event.type === 'keydown') {
        if ((event as KeyboardEvent).key !== 'Escape') return;
        root.current?.querySelector<HTMLButtonElement>('button')?.focus();
      } else if (root.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', dismiss);
    };
  }, [open]);
  return (
    <span
      className="gallery-exhausted-popover"
      ref={root}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        className="gallery-footer-icon gallery-exhausted-icon"
        type="button"
        aria-label="Demo usage exhausted"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(current => !current)}
      >
        <CircleAlert aria-hidden="true" />
      </button>
      {open && (
        <div
          id={panelId}
          className="gallery-exhausted-panel gallery-hover-panel"
          data-side="top"
          data-align="end"
          role="dialog"
          aria-label="Demo usage exhausted"
        >
          You are out of demo usage for this session.{' '}
          {waitlistUrl && (
            <>
              <a href={waitlistUrl}>Join the waitlist</a> for more credits!
            </>
          )}
        </div>
      )}
    </span>
  );
};

/** Shared settings, usage, and account display; listening and its indicator stay in the demo. */
export const GallerySpeechControls = () => {
  const session = useGallerySpeech();
  const { isDeveloperView, openSettings, settingsNotice, allowance, tokenUsage, account } =
    useContext(GalleryModelContext);
  const snapshot = session?.snapshot;
  const percent = galleryUsagePercent(allowance);
  const phase =
    percent === undefined
      ? 'unavailable'
      : percent >= 100
        ? 'exhausted'
        : percent >= 80
          ? 'warning'
          : 'normal';
  return (
    <section
      className="gallery-footer-controls"
      aria-label="Operation status"
      data-usage-phase={phase}
      data-guest={!account?.user}
    >
      <div className="gallery-speech-indicators" role="group" aria-label="Gallery controls">
        {openSettings && (
          <GalleryTooltipButton
            className="gallery-footer-icon gallery-settings-button"
            // A notice opens with the demo it concerns and opens again on the next such visit.
            key={settingsNotice}
            defaultOpen={!!settingsNotice}
            aria-label="Settings"
            description={
              settingsNotice ?? (isDeveloperView ? 'Configure models' : 'Account and usage')
            }
            onClick={openSettings}
          >
            <Settings aria-hidden="true" />
          </GalleryTooltipButton>
        )}
        <GalleryAccountButton />
        {phase === 'exhausted' && <GalleryExhaustedButton waitlistUrl={account?.waitlistUrl} />}
      </div>
      {tokenUsage ? (
        <GalleryTokenCounter usage={tokenUsage} />
      ) : (
        percent !== undefined && <GalleryUsageMeter percent={percent} />
      )}
      {(snapshot?.error || snapshot?.input.error) && (
        <p role="alert">{snapshot.error ?? snapshot.input.error?.message}</p>
      )}
    </section>
  );
};
