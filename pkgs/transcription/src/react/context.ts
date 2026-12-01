import { createContext } from 'react';
import type { useMicrophoneTranscriber } from './useMicrophoneTranscriber';

export const MicrophoneTranscriberContext = createContext<ReturnType<
  typeof useMicrophoneTranscriber
> | null>(null);
