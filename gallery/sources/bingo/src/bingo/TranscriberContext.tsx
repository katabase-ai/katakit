import type { SpeechEvents } from '../ui/TranscriptionModel';
import type { useTranscriber } from '@katakit/transcription/react';
import { createContext } from 'react';

export const TranscriberContext = createContext<ReturnType<typeof useTranscriber<SpeechEvents>>>(
  null!
);
