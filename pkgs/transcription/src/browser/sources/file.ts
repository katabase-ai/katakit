import type { AudioInput } from '../audioInput';
import { browserInput } from '../audioStream';

/** Playback position and duration are in seconds. Stop retains position; completion rewinds. */
export type FileAudioInput = AudioInput & {
  readonly position: number;
  readonly duration: number | undefined;
  seek(seconds: number): void;
};

/** Play a local audio or video file aloud at normal speed when the first reader attaches. */
export const createFileAudioInput = (file: File): FileAudioInput => {
  let position = 0;
  let duration: number | undefined;
  let element: HTMLVideoElement | undefined;
  const input = browserInput(async (signal, end) => {
    const media = document.createElement('video');
    const url = URL.createObjectURL(file);
    element = media;
    signal.addEventListener(
      'abort',
      () => {
        position = media.ended ? 0 : media.currentTime;
        element = undefined;
        media.onended = media.onerror = media.onloadedmetadata = null;
        media.pause();
        media.removeAttribute('src');
        media.load();
        URL.revokeObjectURL(url);
      },
      { once: true }
    );
    media.playsInline = true;
    media.onloadedmetadata = () => {
      duration = Number.isFinite(media.duration) ? media.duration : undefined;
    };
    media.onerror = () =>
      end(new Error('Cannot play this clip. Choose a browser-supported audio or video file.'));
    media.onended = () => end();
    media.src = url;
    if (position) media.currentTime = position;
    return {
      connect(context) {
        const source = context.createMediaElementSource(media);
        source.connect(context.destination);
        return source;
      },
      play: () => media.play(),
    };
  });
  return {
    get current() {
      return input.current;
    },
    get state() {
      return input.state;
    },
    subscribe: input.subscribe,
    prepare: input.prepare,
    start: input.start,
    stop: input.stop,
    dispose: input.dispose,
    get position() {
      return element?.currentTime ?? position;
    },
    get duration() {
      return duration;
    },
    seek(seconds: number) {
      if (!Number.isFinite(seconds) || seconds < 0)
        throw new RangeError('Invalid playback position');
      position = seconds;
      if (element) element.currentTime = seconds;
    },
  };
};
