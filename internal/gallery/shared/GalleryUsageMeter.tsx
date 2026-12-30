import { CircleAlert } from 'lucide-react';
import { GalleryTooltipButton } from './GalleryTooltip';
import type { GalleryAllowance, GalleryTokenUsage } from './GalleryUsageProvider';

/** Percent used is derived only from a valid host allowance; missing data is never shown as 0%. */
export const galleryUsagePercent = (allowance?: GalleryAllowance) => {
  if (
    !allowance ||
    !Number.isFinite(allowance.total) ||
    !Number.isFinite(allowance.remaining) ||
    allowance.total <= 0 ||
    allowance.remaining < 0 ||
    allowance.remaining > allowance.total
  )
    return undefined;
  return allowance.remaining === 0
    ? 100
    : Math.min(99, Math.floor((1 - allowance.remaining / allowance.total) * 100 + 1e-8));
};

export const GalleryUsageMeter = ({
  percent,
  unavailableReason,
  presentation = 'footer',
}: {
  percent?: number;
  unavailableReason?: string;
  presentation?: 'footer' | 'settings';
}) => {
  if (percent === undefined && presentation === 'settings')
    return <p role="status">{unavailableReason ?? 'Usage unavailable'}</p>;
  if (percent === undefined)
    return (
      <div className="gallery-usage-unavailable" role="alert">
        <GalleryTooltipButton
          className="gallery-usage-error-button"
          aria-label="Usage unavailable"
          description={unavailableReason ?? 'The service has not reported usage yet.'}
        >
          <CircleAlert aria-hidden="true" />
          <span>Usage unavailable</span>
        </GalleryTooltipButton>
      </div>
    );
  const meter = (
    <>
      <progress
        aria-label="Demo usage"
        aria-valuetext={`${percent}% used; ${100 - percent}% remaining`}
        max={100}
        value={percent}
      />
      <span className="gallery-usage-percent" aria-live="polite">
        {percent}%{presentation === 'settings' && ' used'}
      </span>
    </>
  );
  if (presentation === 'settings') return <div className="gallery-usage-meter">{meter}</div>;
  const description = `${percent}% of available demo usage used. See Settings for details.`;
  return (
    <GalleryTooltipButton
      className="gallery-usage-meter"
      aria-label={description}
      description={description}
    >
      <span>Usage</span>
      {meter}
    </GalleryTooltipButton>
  );
};

/** Personal keys have no gallery budget, so show tokens rather than a percentage bar. */
export const GalleryTokenCounter = ({
  usage,
  presentation = 'footer',
}: {
  usage: GalleryTokenUsage;
  presentation?: 'footer' | 'settings';
}) => {
  const total = usage.total.toLocaleString('en-US');
  const value = usage.incomplete
    ? usage.total > 0
      ? `≥${total} tokens`
      : 'Unavailable'
    : `${total} tokens`;
  if (presentation === 'settings') return <p aria-live="polite">{value} this session</p>;
  const description = `${usage.incomplete ? 'Some responses did not report token usage. ' : ''}${total} input and output tokens reported for personal-key responses this session. The count includes all keys and models used in this tab and resets on reload. Canceled requests may use tokens that are not reported here.`;
  return (
    <GalleryTooltipButton
      className="gallery-usage-meter"
      aria-label={`Usage: ${value} this session`}
      description={description}
    >
      <span>Usage</span>
      <span className="gallery-usage-tokens" aria-live="polite">
        {value}
      </span>
    </GalleryTooltipButton>
  );
};
