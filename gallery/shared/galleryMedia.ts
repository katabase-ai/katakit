import type { createMicrophoneStream } from '@katakit/transcription/browser';

export type GalleryStream = Awaited<ReturnType<typeof createMicrophoneStream>>;

// A controller is single-use. Set the preference before the browser opens its picker.
const tabFocusOptions = () => {
  const { CaptureController } = globalThis as typeof globalThis & {
    CaptureController?: new () => {
      setFocusBehavior: (behavior: 'focus-capturing-application') => void;
    };
  };
  if (!CaptureController?.prototype.setFocusBehavior) return {};
  try {
    const controller = new CaptureController();
    controller.setFocusBehavior('focus-capturing-application');
    return { controller };
  } catch {
    // Partial browser support must not prevent sharing.
    return {};
  }
};

export type GalleryMedia = {
  ready: Promise<unknown>;
  onEnded?: (error?: Error) => void;
  open: () => Promise<GalleryStream>;
  stop: () => Promise<void>;
};

/** Subscribe to a tab directly from a user gesture, without a speech model or audible playback. */
export const openGalleryTab = async (context: AudioContext, signal: AbortSignal) => {
  signal.throwIfAborted();
  const media = prepareGalleryMedia(undefined, context.sampleRate);
  const stop = () => {
    void media.stop();
  };
  signal.addEventListener('abort', stop, { once: true });
  let failure: Error | undefined;
  media.onEnded = error => {
    failure = error;
    stop();
  };
  try {
    const handle = await media.open();
    signal.throwIfAborted();
    if (handle.sampleRate !== context.sampleRate)
      throw new Error('Tab audio sample rate mismatch.');
    const stream = handle.getStream().pipeThrough(
      new TransformStream<Float32Array, Float32Array>({
        flush() {
          if (failure) throw failure;
        },
      })
    );
    return { stream, stop: media.stop };
  } catch (error) {
    await media.stop();
    throw error;
  }
};

/** Prepare synchronously in the visitor's click. The speech lease owns the grant
 * during model loading and releases it even if the chooser resolves after exit. */
export const prepareGalleryMedia = (
  clip?: { file: File; position: number },
  sampleRate?: number
): GalleryMedia => {
  const context = new AudioContext(sampleRate === undefined ? undefined : { sampleRate });
  const resumed = context.resume();
  let stopped = false;
  let grant: MediaStream | undefined;
  let element: HTMLVideoElement | undefined;
  let url: string | undefined;
  let node: AudioWorkletNode | undefined;
  let source: AudioNode | undefined;
  const readers = new Set<ReadableStreamDefaultController<Float32Array>>();
  const finish = (error?: Error) => {
    if (!stopped) media.onEnded?.(error);
  };
  const request = async () => {
    if (clip) return;
    if (!navigator.mediaDevices?.getDisplayMedia)
      throw new Error('Tab audio is unavailable. Try desktop Chrome or Edge.');
    const options = {
      ...tabFocusOptions(),
      video: true,
      audio: true,
      selfBrowserSurface: 'exclude',
      systemAudio: 'exclude',
    } as const;
    const stream = await navigator.mediaDevices.getDisplayMedia(options);
    if (stopped) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    grant = stream;
    if (!stream.getAudioTracks().length)
      throw new Error('Choose a browser tab and enable Share tab audio.');
    for (const track of stream.getTracks()) track.onended = () => finish();
  };
  const prepared = Promise.all([resumed, request()]);
  // Even a rejected or cancelled lease must observe a late browser rejection.
  const observe = async (promise: Promise<unknown>, onFailure?: () => void) => {
    try {
      await promise;
    } catch {
      onFailure?.();
    }
  };
  void observe(prepared);
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    grant?.getTracks().forEach(track => track.stop());
    if (element && clip) {
      clip.position = element.ended ? 0 : element.currentTime;
      element.pause();
      element.removeAttribute('src');
      element.load();
    }
    if (url) URL.revokeObjectURL(url);
    source?.disconnect();
    if (node) {
      node.port.onmessage = null;
      node.port.close();
      node.disconnect();
    }
    for (const reader of readers) reader.close();
    readers.clear();
    await context.close();
  };
  const media: GalleryMedia = {
    ready: prepared,
    stop,
    open: async () => {
      await prepared;
      if (stopped) throw new Error('Capture cancelled.');
      const moduleUrl = URL.createObjectURL(
        new Blob(
          [
            `
        registerProcessor('gallery-input', class extends AudioWorkletProcessor {
          process(inputs) {
            const samples = inputs[0]?.[0];
            if (samples?.length) this.port.postMessage(samples);
            return true;
          }
        });
      `,
          ],
          { type: 'text/javascript' }
        )
      );
      try {
        await context.audioWorklet.addModule(moduleUrl);
      } finally {
        URL.revokeObjectURL(moduleUrl);
      }
      if (stopped) throw new Error('Capture cancelled.');
      node = new AudioWorkletNode(context, 'gallery-input', {
        numberOfOutputs: 0,
        channelCount: 1,
        channelCountMode: 'explicit',
      });
      node.onprocessorerror = () => finish(new Error('Audio processing failed.'));
      let level = 0;
      node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        let sum = 0;
        for (const sample of data) sum += sample * sample;
        level = Math.sqrt(sum / data.length);
        for (const reader of readers) reader.enqueue(data);
      };
      if (clip) {
        element = document.createElement('video');
        element.playsInline = true;
        url = URL.createObjectURL(clip.file);
        element.src = url;
        element.currentTime = clip.position;
        element.onended = () => finish();
        element.onerror = () => finish(new Error('Cannot play this clip. Try another file.'));
        source = context.createMediaElementSource(element);
        source.connect(context.destination);
      } else {
        if (!grant?.getAudioTracks().some(track => track.readyState === 'live'))
          throw new Error('Tab sharing ended. Choose the tab again.');
        source = context.createMediaStreamSource(grant);
      }
      source.connect(node);
      let playing = false;
      return {
        sampleRate: context.sampleRate,
        getLevel: () => level,
        stop,
        getStream: () => {
          let reader: ReadableStreamDefaultController<Float32Array>;
          return new ReadableStream<Float32Array>({
            start(controller) {
              if (stopped) return controller.close();
              reader = controller;
              readers.add(reader);
              if (element && !playing) {
                playing = true;
                void observe(element.play(), () => finish(new Error('Unable to play this clip.')));
              }
            },
            cancel() {
              readers.delete(reader);
            },
          });
        },
      };
    },
  };
  return media;
};
