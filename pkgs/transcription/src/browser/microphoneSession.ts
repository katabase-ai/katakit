import { createInput } from './audioInput';
import { createMicrophoneStream } from './microphone';

type Microphone = Awaited<ReturnType<typeof createMicrophoneStream>>;

/** Share a pending microphone request. Disable cancels the wait and releases late grants.
 * Supply an alternative opener to acquire a compatible stoppable handle. */
export const createMicrophoneSession = (open = createMicrophoneStream) => {
  const input = createInput<Microphone>(() => {
    let handle: Microphone;
    let cancelled = false;
    return {
      async prepare() {
        handle = await open();
        if (cancelled) await handle.stop();
      },
      start: async () => handle,
      async stop() {
        cancelled = true;
        await handle?.stop();
      },
    };
  });
  return {
    get current() {
      return input.current;
    },
    get opening() {
      return input.opening;
    },
    enable: input.start,
    disable: input.stop,
  };
};
