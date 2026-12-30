import { useContext, useState } from 'react';
import { GalleryModelContext } from './galleryModel';
import { GalleryTranscriptionModel } from './GalleryTranscriptionModel';
import { GalleryTokenCounter, GalleryUsageMeter, galleryUsagePercent } from './GalleryUsageMeter';
import './galleryFooterControls.css';
import './galleryPublicSettings.css';

/** Public account presentation; the host owns real identity, authentication, and allowance. */
export const GalleryPublicSettings = ({
  privacyUrl,
  termsUrl,
}: {
  privacyUrl?: string;
  termsUrl?: string;
}) => {
  const { account, allowance, tokenUsage, usageUnavailableReason } =
    useContext(GalleryModelContext);
  const [notice, setNotice] = useState('');
  const percent = galleryUsagePercent(allowance);
  const phase =
    percent === undefined
      ? 'unavailable'
      : percent >= 100
        ? 'exhausted'
        : percent >= 80
          ? 'warning'
          : 'normal';
  const activate = (action: (() => void) | undefined, unavailable: string) => {
    setNotice(action ? '' : unavailable);
    action?.();
  };
  return (
    <article
      className="gallery-settings gallery-public-settings"
      aria-labelledby="gallery-settings-title"
    >
      <h1 id="gallery-settings-title">Settings</h1>
      <section aria-labelledby="gallery-settings-account-title">
        <h2 id="gallery-settings-account-title">Katabase</h2>
        {account?.user ? (
          <>
            <p>
              Signed in as <strong>{account.user.name}</strong>.
            </p>
            <button
              type="button"
              className="gallery-text-link"
              onClick={() =>
                activate(account.onOpenAccount, 'Account settings aren’t available here yet.')
              }
            >
              Manage account
            </button>
          </>
        ) : (
          <>
            <p>See how people use your application.</p>
            {account?.waitlistUrl && <a href={account.waitlistUrl}>Join the waitlist</a>}
          </>
        )}
        {notice && <p role="status">{notice}</p>}
      </section>
      <section data-usage-phase={phase} aria-labelledby="gallery-settings-allowance-title">
        <h2 id="gallery-settings-allowance-title">Usage</h2>
        {tokenUsage ? (
          <GalleryTokenCounter usage={tokenUsage} presentation="settings" />
        ) : (
          <>
            <GalleryUsageMeter
              percent={percent}
              unavailableReason={usageUnavailableReason}
              presentation="settings"
            />
            {percent !== undefined && allowance && (
              <p>
                {allowance.remaining.toFixed(2)} of {allowance.total} credits remaining
              </p>
            )}
            {phase === 'warning' && <p>You’re close to your free usage limit.</p>}
            {phase === 'exhausted' && <p>You’ve reached your free usage limit.</p>}
          </>
        )}
        {(privacyUrl || termsUrl) && (
          <p className="gallery-settings-privacy">
            {privacyUrl && (
              <a href={privacyUrl} target="_blank" rel="noopener noreferrer">
                Privacy Policy
              </a>
            )}
            {termsUrl && (
              <a href={termsUrl} target="_blank" rel="noopener noreferrer">
                Terms of Service
              </a>
            )}
          </p>
        )}
      </section>
      <GalleryTranscriptionModel heading />
    </article>
  );
};
