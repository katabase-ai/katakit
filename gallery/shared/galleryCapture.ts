import type { ReactNode } from 'react';
import {
  createMicrophoneTranscriber,
  transcriptionModels as publishedModels,
  type TranscriptionModelId as PublishedModelId,
} from '@katakit/transcription/browser';

// The distributable host pairs the published capture API with the pinned demo snapshots.
// In development the same lease contract is implemented by the streaming React hooks.
export type TranscriptionModelId = PublishedModelId | 'vosk';
export type CaptureOptions = Omit<Parameters<typeof createMicrophoneTranscriber>[0], 'model'> & {
  model: TranscriptionModelId;
  onTurnEnd?: () => void;
};
export const createGalleryCapture = (
  { model, ...options }: CaptureOptions,
  _render: (engine: ReactNode) => void
) => {
  if (model === 'vosk') throw new Error('Vosk requires the streaming transcription adapter.');
  return createMicrophoneTranscriber({ ...options, model });
};
export const transcriptionModels: readonly { id: TranscriptionModelId; label: string }[] =
  publishedModels;
