import type { ReactNode } from 'react';
import { createMicrophoneTranscriber } from '@katakit/transcription/browser';

// The distributable host pairs the published capture API with the pinned demo snapshots.
// In development the same lease contract is implemented by the streaming React hooks.
export type CaptureOptions = Parameters<typeof createMicrophoneTranscriber>[0] & {
  onTurnEnd?: () => void;
};
export const createGalleryCapture = (
  options: CaptureOptions,
  _render: (engine: ReactNode) => void
) => createMicrophoneTranscriber(options);
export { transcriptionModels } from '@katakit/transcription/browser';
