import { createContext, useEffect, useState, useRef } from 'react';
import { createMicrophoneStream } from '../browser/microphone';
import { createMicrophoneSession } from '../browser/microphoneSession';

/** Own microphone capture and request the selected browser suppression setting on enable. */
export const useMicrophone = ({ noiseSuppression = true } = {}) => {
  const requested = useRef(noiseSuppression);
  const [session] = useState(() =>
    createMicrophoneSession(() => createMicrophoneStream({ noiseSuppression: requested.current }))
  );
  const [handle, setHandle] = useState(session.current);

  const enable = async () => {
    if (!session.opening) requested.current = noiseSuppression;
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
    ...(handle?.noiseSuppression === undefined
      ? {}
      : { noiseSuppression: handle.noiseSuppression }),
    getLevel: handle?.getLevel,
    enable,
    disable,
  };
};

export const MicrophoneContext = createContext<ReturnType<typeof useMicrophone> | null>(null);
