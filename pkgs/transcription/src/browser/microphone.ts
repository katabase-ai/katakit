import { createMicrophoneInput } from './sources/microphone';

/** Open one microphone immediately and return a stoppable PCM handle. */
export const createMicrophoneStream = async () => {
  const input = createMicrophoneInput();
  const stream = await input.start();
  if (!stream) throw new DOMException('Microphone ended during setup', 'AbortError');
  return { ...stream, stop: input.dispose };
};
