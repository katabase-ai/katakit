import { createContext, useEffect, useRef, useState } from 'react';
import { createMicrophoneStream } from '../browser/microphone';

type MicrophoneStream = Awaited<ReturnType<typeof createMicrophoneStream>>;

export const useMicrophone = () => {
  const [handle, setHandle] = useState<MicrophoneStream | null>(null);
  // Own the stream immediately, including the gap before React commits the enabled state.
  const owner = useRef<{ stream?: MicrophoneStream } | null>(null);

  const enable = async () => {
    if (owner.current?.stream) return;
    const request: { stream?: MicrophoneStream } = {};
    owner.current = request;
    const stream = await createMicrophoneStream();
    // Permission may arrive after the visitor cancelled setup or left the demo.
    if (owner.current !== request) return stream.stop();
    request.stream = stream;
    setHandle(stream);
  };

  const release = () => {
    const stream = owner.current?.stream;
    owner.current = null;
    void stream?.stop();
  };
  useEffect(() => release, []);

  const disable = () => {
    release();
    setHandle(null);
  };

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
