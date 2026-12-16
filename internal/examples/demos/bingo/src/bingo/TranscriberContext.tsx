import { MoonshineEvents } from '@katakit/transcription/adapters/moonshine';
import { useTranscriber } from '@katakit/transcription/react';
import { createContext } from 'react';

export const TranscriberContext = createContext<ReturnType<typeof useTranscriber<MoonshineEvents>>>(
  null!
);
