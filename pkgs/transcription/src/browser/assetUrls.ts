import { TranscriptionError } from '../lifecycle/errors';

export const defaultTranscriptionAssetsBaseUrl = '/transcription-assets/';

export const transcriptionAssetUrl = (base: string, file: string) => {
  const documentUrl =
    typeof document !== 'undefined' ? document.baseURI : globalThis.location?.href;
  if (!documentUrl)
    throw new TranscriptionError(
      'unsupported-environment',
      'A browser document or worker URL is required to resolve speech assets.'
    );
  return new URL(file, new URL(base.endsWith('/') ? base : `${base}/`, documentUrl)).href;
};
