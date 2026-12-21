import { createContext, useEffect, useState } from 'react';
import { createMicrophoneStream } from '../browser/microphone';

export const useMicrophone = () => {
  const [handle, setHandle] = useState<Awaited<ReturnType<typeof createMicrophoneStream>> | null>(
    null
  );

  /**
   * Creates a new microphone stream everytime it gets
   * enabled.
   */
  const enable = async () => {
    if (handle) return;
    const stream = await createMicrophoneStream();
    setHandle(stream);
  };

  const disable = () => {
    handle?.stop();
    setHandle(null);
  };

  useEffect(() => {
    return () => {
      handle?.stop();
    };
  }, [handle]);

  return {
    enabled: !!handle,
    getStream: handle?.getStream,
    sampleRate: handle?.sampleRate,
    getLevel: handle?.getLevel,
    enable,
    disable,
  };
};

export const MicrophoneContext = createContext<ReturnType<typeof useMicrophone> | null>(null);
