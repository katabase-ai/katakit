import { inputs, legacyGalleryMedia, legacyMicrophone, type Input } from './galleryAudioCompat';

export type GalleryStream = {
  readonly sampleRate: number;
  getStream(): ReadableStream<Float32Array>;
  getLevel(): number;
};
export type GalleryMedia = {
  ready: Promise<unknown>;
  onEnded?: (error?: Error) => void;
  open: () => Promise<GalleryStream | undefined>;
  stop: () => Promise<void>;
};

/** Microphone permission waits until every model is ready. */
export const createGalleryMicrophone = (): GalleryMedia =>
  inputs ? recording(inputs.microphone(), Promise.resolve()) : legacyMicrophone();

/** Start the picker during the click. The speech lease owns the grant while models load. */
export const prepareGalleryMedia = (clip?: { file: File; position: number }): GalleryMedia => {
  if (!inputs) return legacyGalleryMedia(clip);
  const file = clip && inputs.file(clip.file);
  if (clip && file) file.seek(clip.position);
  const input = file ?? inputs.tab();
  return recording(input, input.prepare(), () => {
    if (clip && file) clip.position = file.position;
  });
};

// A recording owns one input from the gesture through EOF. Both the speech
// lease and the recognizer can request release, but they share the same stop.
const recording = (input: Input, ready: Promise<void>, onStop?: () => void): GalleryMedia => {
  // The owner might still be attaching when the user dismisses the chooser.
  void (async () => {
    try {
      await ready;
    } catch {
      /* The lease handles this rejection when attached. */
    }
  })();
  let opened = false;
  let stopping: Promise<void> | undefined;
  const unsubscribe = input.subscribe(state => {
    if (state.phase === 'ended') media.onEnded?.();
    if (state.phase === 'error' && opened) media.onEnded?.(state.error);
  });
  const stop = async () => {
    unsubscribe();
    try {
      await input.dispose();
    } finally {
      onStop?.();
    }
  };
  const media: GalleryMedia = {
    ready,
    stop: () => (stopping ??= stop()),
    async open() {
      await ready;
      if (input.state.phase === 'error') throw input.state.error;
      if (stopping) return;
      // A tab can end before the lease attaches its callback. Starting the
      // ended input again here would reopen the picker outside the gesture.
      if (input.state.phase === 'ended' || input.state.phase === 'stopping')
        throw new DOMException('Capture ended before recording started.', 'AbortError');
      const stream = await input.start();
      opened = !!stream;
      return stream;
    },
  };
  return media;
};
