import { createContext, useEffect, useState } from 'react';
import { createMicrophoneStream } from '../browser/microphone';
import { traceCapture } from '../captureTrace';

export const useMicrophone = () => {
  const [handle, setHandle] = useState<Awaited<ReturnType<typeof createMicrophoneStream>> | null>(
    null
  );

  /**
   * Creates a new microphone stream everytime it gets
   * enabled.
   */
  const enable = async () => {
    traceCapture('react.microphone.enable', { alreadyEnabled: !!handle });
    if (handle) return;
    const stream = await createMicrophoneStream();
    traceCapture('react.microphone.enable.created', { sampleRate: stream.sampleRate });
    setHandle(stream);
  };

  const disable = () => {
    traceCapture('react.microphone.disable', { hasHandle: !!handle });
    handle?.stop();
    setHandle(null);
  };

  useEffect(() => {
    return () => {
      traceCapture('react.microphone.cleanup', { hasHandle: !!handle });
      handle?.stop();
    };
  }, [handle]);

  return {
    enabled: !!handle,
    stream: handle?.stream,
    sampleRate: handle?.sampleRate,
    getLevel: handle?.getLevel,
    enable,
    disable,
  };
};

export const MicrophoneContext = createContext<ReturnType<typeof useMicrophone> | null>(null);
