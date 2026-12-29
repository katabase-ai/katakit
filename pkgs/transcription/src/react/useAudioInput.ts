import { useEffect, useState, useSyncExternalStore } from 'react';
import type { AudioInput } from '../browser/audioInput';

/** Own one idle input per mount. The factory must be pure; remount to change sources.
 * Lifecycle transitions re-render the owner. Cleanup stops capture even during setup. */
export const useAudioInput = <T extends AudioInput>(create: () => T): T => {
  const [input] = useState(create);
  const snapshot = () => input.state;
  useSyncExternalStore(input.subscribe, snapshot, snapshot);
  // React may repeat effect setup after cleanup with the same input.
  useEffect(() => {
    const stop = async () => {
      try {
        await input.stop();
      } catch {
        // The input also publishes cleanup failures through its state.
      }
    };
    return () => void stop();
  }, [input]);
  return input;
};
