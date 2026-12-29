import { createContext, useEffect, useState } from 'react';
import { createMicrophoneSession } from '../browser/microphoneSession';

export const useMicrophone = () => {
  const [session] = useState(() => createMicrophoneSession());
  const [handle, setHandle] = useState(session.current);

  const enable = async () => {
    const stream = await session.enable();
    if (stream && session.current === stream) setHandle(stream);
  };

  const disable = () => {
    void session.disable();
    setHandle(undefined);
  };

  useEffect(() => () => void session.disable(), [session]);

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
