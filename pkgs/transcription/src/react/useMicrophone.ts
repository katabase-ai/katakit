import { createContext } from 'react';
import { createMicrophoneInput } from '../browser/sources/microphone';
import { useAudioInput } from './useAudioInput';

export const useMicrophone = () => {
  const input = useAudioInput(createMicrophoneInput);
  const handle = input.current;

  const enable = async () => {
    await input.start();
  };

  const disable = () => {
    void input.stop();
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
