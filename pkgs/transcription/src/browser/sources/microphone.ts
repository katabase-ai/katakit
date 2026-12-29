import { trackInput } from './tracks';

/** Create an idle microphone. Permission is requested by prepare or start. */
export const createMicrophoneInput = (
  audio: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true }
) => {
  return trackInput(
    () => navigator.mediaDevices.getUserMedia({ audio }),
    'No microphone audio available.'
  );
};
