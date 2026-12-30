// Remove this module when standalone galleries can pin the audio input release.
import * as browser from '@katakit/transcription/browser';
import * as react from '@katakit/transcription/react';
import type { GalleryMedia, GalleryStream } from './galleryMedia';

export type Input = {
  readonly state: { phase: string; error?: Error };
  prepare(): Promise<void>;
  start(): Promise<GalleryStream | undefined>;
  dispose(): Promise<void>;
  subscribe(listener: (state: { phase: string; error?: Error }) => void): () => void;
};
const api: typeof browser & {
  createMicrophoneInput?: () => Input;
  createFileAudioInput?: (file: File) => Input & { position: number; seek(seconds: number): void };
  createTabAudioInput?: () => Input;
} = browser;
export const inputs =
  'createMicrophoneInput' in api &&
  api.createMicrophoneInput &&
  'createTabAudioInput' in api &&
  api.createTabAudioInput &&
  'createFileAudioInput' in api &&
  api.createFileAudioInput
    ? {
        microphone: api.createMicrophoneInput,
        file: api.createFileAudioInput,
        tab: api.createTabAudioInput,
      }
    : undefined;

// Both versions accept a passive getLevel source. Only workspace hooks can drain.
export const useAudioLevel = react.useMicrophoneLevel;
export const getDrain = (transcriber: {
  state: react.TranscriberState;
  drain?: () => Promise<void>;
}) => transcriber.drain;

// 0.3.0 exposes only an uncancellable opener. Release a late grant without
// holding navigation open, even when the permission dialog is still visible.
export const legacyMicrophone = (): GalleryMedia => {
  const cancelled = Promise.withResolvers<undefined>();
  let stopped = false;
  let stream: Awaited<ReturnType<typeof browser.createMicrophoneStream>> | undefined;
  const open = async () => {
    const grant = await browser.createMicrophoneStream();
    if (stopped) {
      await grant.stop();
      return;
    }
    stream = grant;
    return grant;
  };
  return {
    ready: Promise.resolve(),
    open: () => Promise.race([open(), cancelled.promise]),
    async stop() {
      stopped = true;
      cancelled.resolve(undefined);
      await stream?.stop();
    },
  };
};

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

export const legacyGalleryMedia = (clip?: { file: File; position: number }): GalleryMedia => {
  const context = new AudioContext();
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
