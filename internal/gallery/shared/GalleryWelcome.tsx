import { GalleryPrivacyPill } from './GalleryPrivacyBadge';
import { GalleryWelcomeMicrophone } from './GalleryWelcomeMicrophone';
import { GalleryDemoHeader, useGalleryDemoHeader } from './GalleryDemoHeader';
import { useGalleryDemoReady } from './GalleryDemoFrame';
import { galleryWelcomeDetails } from './galleryWelcomeDetails';
import './galleryWelcome.css';

export const GalleryWelcome = ({
  privacyUrl,
  termsUrl,
}: {
  privacyUrl?: string;
  termsUrl?: string;
}) => {
  const hasHeader = useGalleryDemoHeader();
  // Page readiness follows code/hydration, not microphone permission or model downloads.
  useGalleryDemoReady(true);
  const content = (
    <div className="gallery-welcome">
      <GalleryWelcomeMicrophone />
      <section className="gallery-welcome-section" aria-labelledby="gallery-cloud-title">
        <h2 id="gallery-cloud-title">How cloud servers work</h2>
        <p>
          Demos marked Cloud-assisted send transcript text to a model service when you use their
          cloud features. The service can organize what was said or respond to the conversation as
          it unfolds. Microphone audio stays on your device; on-device demos do not send transcript
          text for cloud processing.
        </p>
        <ul className="gallery-welcome-marker-key" aria-label="Demo data handling">
          <li>
            Demos marked with{' '}
            <GalleryPrivacyPill dataHandling={{ audio: 'device', transcribedText: 'device' }} />{' '}
            keep microphone audio and transcript text on your device.
          </li>
          <li>
            Demos marked with{' '}
            <GalleryPrivacyPill dataHandling={{ audio: 'device', transcribedText: 'cloud' }} /> use
            cloud-based models to process transcript text. Your audio still stays on your device.
          </li>
        </ul>
        {(privacyUrl || termsUrl) && (
          <p className="gallery-welcome-privacy">
            {privacyUrl ? 'Learn how the host handles your data in its ' : 'Read the host’s '}
            {privacyUrl && (
              <a href={privacyUrl} target="_blank" rel="noopener noreferrer">
                Privacy Policy
              </a>
            )}
            {privacyUrl && termsUrl && ', and read its '}
            {termsUrl && (
              <a href={termsUrl} target="_blank" rel="noopener noreferrer">
                Terms of Service
              </a>
            )}
            .
          </p>
        )}
      </section>
    </div>
  );
  return hasHeader ? (
    content
  ) : (
    <GalleryDemoHeader demo={galleryWelcomeDetails}>{content}</GalleryDemoHeader>
  );
};
