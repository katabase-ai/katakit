import { useEffect, useState } from 'react';
import { useMicrophone } from './useMicrophone';

/** Sample the active microphone's RMS level for display. */
export const useMicrophoneLevel = (
  microphone: Pick<ReturnType<typeof useMicrophone>, 'getLevel'> | undefined
) => {
  const [level, setLevel] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!microphone?.getLevel) return;

    const timer = window.setInterval(() => {
      if (microphone?.getLevel) {
        setLevel(microphone.getLevel());
      }
    }, 50);

    return () => {
      window.clearInterval(timer);
      setLevel(undefined);
    };
  }, [microphone?.getLevel]);

  return microphone?.getLevel ? level : undefined;
};
