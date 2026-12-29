import { trackInput } from './tracks';

// Each chooser needs its own controller. Focus retention is an optional hint.
const focusOptions = () => {
  const { CaptureController } = globalThis as typeof globalThis & {
    CaptureController?: new () => {
      setFocusBehavior(behavior: 'focus-capturing-application'): void;
    };
  };
  if (!CaptureController?.prototype.setFocusBehavior) return {};
  try {
    const controller = new CaptureController();
    controller.setFocusBehavior('focus-capturing-application');
    return { controller };
  } catch {
    return {};
  }
};

/** Request a fresh display grant with audio on each capture. Prepare in the click handler. */
export const createTabAudioInput = () => {
  return trackInput(() => {
    if (!navigator.mediaDevices?.getDisplayMedia)
      throw new Error('Tab audio sharing is unavailable. Try desktop Chrome or Edge.');
    const options = {
      ...focusOptions(),
      video: true,
      audio: true,
      preferCurrentTab: false,
      selfBrowserSurface: 'exclude',
      systemAudio: 'exclude',
    } as const;
    return navigator.mediaDevices.getDisplayMedia(options);
  }, 'No audio was shared. Choose a browser tab and enable “Share tab audio”.');
};
