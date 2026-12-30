import { createMicrophoneStream } from './microphone';

type Microphone = Awaited<ReturnType<typeof createMicrophoneStream>>;

/**
 * Own one microphone across repeated enable/disable calls. Concurrent enables
 * share a permission request. Disabling ends the wait immediately and stops
 * any late grant without exposing it to the next recording. The browser may
 * still display its prompt. Await disable before handing off an active stream.
 * Supply an alternative `open` function to acquire a compatible capture handle.
 */
export const createMicrophoneSession = (open = createMicrophoneStream) => {
  let current: Microphone | undefined;
  let pending: ReturnType<typeof Promise.withResolvers<Microphone | undefined>> | undefined;
  let closing: Promise<void> | undefined;

  const acquire = async (request: NonNullable<typeof pending>) => {
    try {
      if (closing) await closing;
      if (pending !== request) return;
      const stream = await open();
      if (pending !== request) {
        await stream.stop();
        return;
      }
      current = stream;
      request.resolve(stream);
    } catch (error) {
      request.reject(error);
    } finally {
      if (pending === request) pending = undefined;
    }
  };

  return {
    /** The active handle, cleared synchronously by disable. */
    get current() {
      return current;
    },
    /** Whether an enable is waiting for capture to become available. */
    get opening() {
      return !!pending;
    },
    /** Resolve with the active stream, or undefined if disabled while opening. */
    enable: () => {
      if (current) return Promise.resolve(current);
      if (pending) return pending.promise;
      const request = Promise.withResolvers<Microphone | undefined>();
      pending = request;
      void acquire(request);
      return request.promise;
    },
    /** Cancel pending permission or release active capture. Safe to repeat. */
    disable: async () => {
      pending?.resolve(undefined);
      pending = undefined;
      const stream = current;
      current = undefined;
      if (!stream) return closing;
      closing = stream.stop();
      try {
        await closing;
      } finally {
        closing = undefined;
      }
    },
  };
};
