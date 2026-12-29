import workletUrl from './pcm-worklet.ts?worker&url';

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

/** Reject on cancellation without waiting for an uncancellable browser permission dialog. */
export const abortable = <T>(promise: Promise<T>, signal: AbortSignal): Promise<T> =>
  new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener('abort', abort, { once: true });
    void (async () => {
      try {
        resolve(await promise);
      } catch (error) {
        reject(error);
      } finally {
        signal.removeEventListener('abort', abort);
      }
    })();
  });

/** Observe a pending browser operation immediately; its owner still awaits the original promise. */
export const observe = async (promise: Promise<unknown>, onError?: (error: unknown) => void) => {
  try {
    await promise;
  } catch (error) {
    onError?.(error);
  }
};

export type MediaCapture = {
  /** Validate the grant before downloading or starting recognition. */
  ready?: Promise<unknown>;
  start: (write: (samples: Float32Array, rate: number) => void) => Promise<void>;
  stop: () => Promise<void>;
};

/** Called in the user gesture, before any model download or gallery lifecycle queue. */
export const prepareMediaCapture = ({
  file,
  position,
  signal,
  onEnded,
  onProgress,
  onError,
}: {
  file?: File;
  position: number;
  signal: AbortSignal;
  onEnded: () => void;
  onProgress: (position: number, duration: number) => void;
  onError: (error: Error) => void;
}): MediaCapture => {
  let stream: MediaStream | undefined;
  let element: HTMLVideoElement | undefined;
  let url: string | undefined;
  let source: AudioNode | undefined;
  let processor: AudioWorkletNode | undefined;
  let flushed: (() => void) | undefined;
  let stopping: Promise<void> | undefined;
  let failed = false;
  const context = new AudioContext();
  const resumed = context.resume();
  // Observe errors immediately, even if the model is still loading when setup fails.
  void observe(resumed);
  const fail = (error: Error) => {
    if (failed || signal.aborted) return;
    failed = true;
    flushed?.();
    onError(error);
  };
  const releaseTracks = () =>
    stream?.getTracks().forEach(track => {
      track.removeEventListener('ended', onEnded);
      track.stop();
    });
  let permission: Promise<MediaStream> | undefined;
  if (!file) {
    try {
      if (!navigator.mediaDevices?.getDisplayMedia)
        throw new Error(
          'Tab audio sharing is unavailable here. Use desktop Chrome or Edge, or upload a clip.'
        );
      const options = {
        ...tabFocusOptions(),
        video: true,
        audio: true,
        // Browser hints, not constraints: the returned audio track is checked below.
        preferCurrentTab: false,
        selfBrowserSurface: 'exclude',
        systemAudio: 'exclude',
      } as const;
      const request = navigator.mediaDevices.getDisplayMedia(options);
      permission = (async () => {
        const grant = await request;
        if (signal.aborted || stopping) {
          grant.getTracks().forEach(track => track.stop());
          throw new DOMException('Sharing cancelled', 'AbortError');
        }
        stream = grant;
        if (!grant.getAudioTracks().length) {
          releaseTracks();
          throw new Error(
            'No audio was shared. Choose a browser tab and enable “Share tab audio”.'
          );
        }
        grant
          .getTracks()
          .forEach(track => track.addEventListener('ended', onEnded, { once: true }));
        return grant;
      })();
    } catch (error) {
      permission = Promise.reject(error);
    }
    void observe(permission);
  }
  const stop = () => {
    stopping ??= (async () => {
      element?.pause();
      if (element) onProgress(element.currentTime, element.duration);
      source?.disconnect();
      releaseTracks();
      try {
        if (processor && !failed && context.state === 'running') {
          await new Promise<void>(resolve => {
            const stateChanged = () => {
              if (context.state !== 'running') finish();
            };
            // A failed audio thread must not keep navigation waiting forever.
            const timer = setTimeout(() => {
              failed = true;
              finish();
              onError(new Error('Audio capture could not finish its final buffer.'));
            }, 2000);
            const finish = () => {
              clearTimeout(timer);
              context.removeEventListener('statechange', stateChanged);
              flushed = undefined;
              resolve();
            };
            flushed = finish;
            context.addEventListener('statechange', stateChanged);
            processor!.port.postMessage({ type: 'flush' });
          });
        }
      } finally {
        processor?.disconnect();
        processor?.port.close();
        if (element) {
          element.onended =
            element.onerror =
            element.ontimeupdate =
            element.onloadedmetadata =
              null;
          element.removeAttribute('src');
          element.load();
        }
        if (url) URL.revokeObjectURL(url);
        if (context.state !== 'closed') await context.close();
      }
    })();
    return stopping;
  };
  const ready = permission ? abortable(permission, signal) : resumed;
  void observe(ready);
  return {
    ready,
    stop,
    start: async write => {
      try {
        const granted = permission && (await abortable(permission, signal));
        await abortable(resumed, signal);
        await abortable(context.audioWorklet.addModule(workletUrl), signal);
        signal.throwIfAborted();
        if (stopping) throw new DOMException('Capture stopped', 'AbortError');
        processor = new AudioWorkletNode(context, 'topic-pcm');
        processor.onprocessorerror = () =>
          fail(new Error('Audio processing failed. Try the source again.'));
        processor.port.onmessage = ({
          data,
        }: MessageEvent<{ type: string; samples: Float32Array }>) => {
          if (data.type === 'flushed') flushed?.();
          else if (!failed) {
            try {
              write(data.samples, context.sampleRate);
            } catch (error) {
              fail(error instanceof Error ? error : new Error(String(error)));
            }
          }
        };
        processor.connect(context.destination);
        if (file) {
          element = document.createElement('video');
          element.preload = 'auto';
          element.playsInline = true;
          url = URL.createObjectURL(file);
          const media = element;
          const ready = new Promise<void>((resolve, reject) => {
            media.onloadedmetadata = () => resolve();
            media.onerror = () =>
              reject(
                new Error(
                  'This clip could not be decoded. Try an MP3, WAV, or a browser-supported MP4/WebM file.'
                )
              );
          });
          media.src = url;
          await abortable(ready, signal);
          signal.throwIfAborted();
          if (position && position < media.duration) media.currentTime = position;
          media.ontimeupdate = () => onProgress(media.currentTime, media.duration);
          media.onended = onEnded;
          media.onerror = () => fail(new Error('Clip playback failed. Choose another file.'));
          source = context.createMediaElementSource(media);
          source.connect(processor);
          source.connect(context.destination);
          await abortable(media.play(), signal);
        } else if (granted) {
          if (!granted.getAudioTracks().some(track => track.readyState === 'live'))
            throw new Error('Tab sharing ended. Choose the tab again.');
          source = context.createMediaStreamSource(granted);
          source.connect(processor);
        }
      } catch (error) {
        await stop();
        throw error;
      }
    },
  };
};
