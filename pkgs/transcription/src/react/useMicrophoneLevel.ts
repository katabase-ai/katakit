import { useState } from 'react';
import type { useMicrophoneTranscriber } from './useMicrophoneTranscriber';
import { useMicrophoneTranscriberCallbacks } from './useMicrophoneTranscriberCallbacks';

export const useMicrophoneLevel = (
  microphoneTranscriber: ReturnType<typeof useMicrophoneTranscriber>
) => {
  const [level, setLevel] = useState<number>(0);

  useMicrophoneTranscriberCallbacks(microphoneTranscriber, {
    onLevelChange: setLevel,
  });

  return level;
};
