import * as browser from '@katakit/transcription/browser';
import { legacyGalleryMedia } from './legacyGalleryMedia';

export type GalleryStream = Awaited<ReturnType<typeof browser.createMicrophoneStream>>;
export type GalleryMedia = {
  ready: Promise<unknown>;
  onEnded?: (error?: Error) => void;
  open: () => Promise<GalleryStream>;
  stop: () => Promise<void>;
};

// Public copies still type-check against 0.3.0. Drop this structural subset and
// legacyGalleryMedia together when the gallery pins the new browser entry point.
type Input = {
  prepare(): Promise<void>;
  start(): Promise<Omit<GalleryStream, 'stop'> | undefined>;
  dispose(): Promise<void>;
  subscribe(listener: (state: { phase: string; error?: Error }) => void): () => void;
};
const api: typeof browser & {
  createFileAudioInput?: (file: File) => Input & { position: number; seek(seconds: number): void };
  createTabAudioInput?: () => Input;
} = browser;

/** Start the picker during the click. The speech lease owns the grant while models load. */
export const prepareGalleryMedia = (clip?: { file: File; position: number }): GalleryMedia => {
  if (
    !('createTabAudioInput' in api && 'createFileAudioInput' in api) ||
    !api.createTabAudioInput ||
    !api.createFileAudioInput
  )
    return legacyGalleryMedia(clip);
  const file = clip && api.createFileAudioInput(clip.file);
  if (clip && file) file.seek(clip.position);
  const input = file ?? api.createTabAudioInput();
  const ready = input.prepare();
  // The owner might still be attaching when the user dismisses the chooser.
  void (async () => {
    try {
      await ready;
    } catch {
      /* The lease handles this rejection when attached. */
    }
  })();
  let ended = false;
  let failure: Error | undefined;
  const unsubscribe = input.subscribe(state => {
    if (state.phase === 'ended' || state.phase === 'error') {
      ended = true;
      failure = state.error;
      if (state.phase === 'ended' || opened) media.onEnded?.(state.error);
    }
  });
  let opened = false;
  let stopped = false;
  const stop = async () => {
    stopped = true;
    unsubscribe();
    await input.dispose();
    if (clip && file) clip.position = file.position;
  };
  const media: GalleryMedia = {
    ready,
    stop,
    async open() {
      await ready;
      if (failure) throw failure;
      if (stopped || ended) throw new DOMException('Capture cancelled', 'AbortError');
      const stream = await input.start();
      if (!stream) throw new DOMException('Capture cancelled', 'AbortError');
      opened = true;
      return { ...stream, stop };
    },
  };
  return media;
};
