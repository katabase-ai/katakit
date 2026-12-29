import * as browser from '@katakit/transcription/browser';

type Open = typeof browser.createMicrophoneStream;
type Stream = Awaited<ReturnType<Open>>;

// Public gallery copies still install 0.3.0. Remove this adapter when the
// gallery pins a release with createMicrophoneSession. The gallery serializes
// commands, so only cancellation can overlap an open on this older API.
const legacySession = (open: Open) => {
  let current: Stream | undefined;
  let pending: ReturnType<typeof Promise.withResolvers<undefined>> | undefined;
  return {
    get current() {
      return current;
    },
    get opening() {
      return !!pending;
    },
    enable: async () => {
      const request = Promise.withResolvers<undefined>();
      pending = request;
      const acquire = async () => {
        const stream = await open();
        if (pending !== request) {
          await stream.stop();
          return undefined;
        }
        current = stream;
        return stream;
      };
      try {
        return await Promise.race([acquire(), request.promise]);
      } finally {
        if (pending === request) pending = undefined;
      }
    },
    disable: async () => {
      pending?.resolve(undefined);
      pending = undefined;
      const stream = current;
      current = undefined;
      await stream?.stop();
    },
  };
};

export const createGalleryMicrophone = () => {
  const api: typeof browser & { createMicrophoneSession?: typeof legacySession } = browser;
  if ('createMicrophoneSession' in api && api.createMicrophoneSession)
    return api.createMicrophoneSession(api.createMicrophoneStream);
  return legacySession(api.createMicrophoneStream);
};
