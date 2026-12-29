import { useEffect, useState } from 'react';
import type { AudioStream } from '../browser/audioInput';

/** Sample an active stream's RMS level for display without owning capture. */
export const useAudioLevel = (
  input: { getLevel: AudioStream['getLevel'] | undefined } | undefined
) => {
  const [level, setLevel] = useState<number | undefined>(undefined);
  const getLevel = input?.getLevel;

  useEffect(() => {
    if (!getLevel) return;

    const timer = window.setInterval(() => {
      setLevel(getLevel());
    }, 50);

    return () => {
      window.clearInterval(timer);
      setLevel(undefined);
    };
  }, [getLevel]);

  return getLevel ? level : undefined;
};

/** Sample a microphone's RMS level for display. */
export const useMicrophoneLevel = useAudioLevel;
