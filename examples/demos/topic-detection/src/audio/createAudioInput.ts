import {
  createBrowserTranscriber,
  createMicrophoneTranscriber,
  type MicrophoneOptions,
  type TranscriptionState,
} from './transcriber';
import { BehaviorSubject } from 'rxjs';
import { abortable, observe, prepareMediaCapture, type MediaCapture } from './mediaCapture';

export type AudioSource = 'microphone' | 'clip' | 'tab';
type Snapshot = {
  source: AudioSource;
  input: TranscriptionState;
  level: number;
  filename?: string;
  position: number;
  duration: number;
  finished: boolean;
};

/** Transient audio ownership only. Final text goes to the host's event-sourced runtime. */
export const createAudioInput = (
  options: MicrophoneOptions,
  dependencies = {
    microphone: createMicrophoneTranscriber,
    browser: createBrowserTranscriber,
    capture: prepareMediaCapture,
  },
  initialSource: AudioSource = 'microphone'
) => {
  const state$ = new BehaviorSubject<Snapshot>({
    source: initialSource,
    input: { phase: 'idle' },
    level: 0,
    position: 0,
    duration: 0,
    finished: false,
  });
  const update = (patch: Partial<Snapshot>) => state$.next({ ...state$.value, ...patch });
  type Recognizer = ReturnType<typeof createBrowserTranscriber>;
  let recognizer: Recognizer | undefined;
  let modelLoaded = false;
  let file: File | undefined;
  let setup: AbortController | undefined;
  let media: MediaCapture | undefined;
  let pendingTab: { controller: AbortController; capture: MediaCapture } | undefined;
  let starting: Promise<void> | undefined;
  let stopping: Promise<void> | undefined;
  let disposal: Promise<void> | undefined;
  let pendingRelease: Promise<void> | undefined;
  let disposed = false;
  let running = false;
  let loading = false;
  let ignored = false;
  let sourceId: string | undefined;
  const report = (input: TranscriptionState) => {
    if (disposed) return;
    update({ input });
    options.onState?.(input);
  };
  const reportLevel = (level: number) => {
    update({ level });
    options.onLevel?.(level);
  };
  const failure = (error: unknown) => {
    if (disposed) return;
    const cause = error instanceof Error ? error : new Error(String(error));
    report({ phase: 'error', error: cause });
  };
  const getRecognizer = (): Recognizer => {
    if (recognizer) return recognizer;
    const microphone = state$.value.source === 'microphone';
    const current = (microphone ? dependencies.microphone : dependencies.browser)({
      ...options,
      onState: input => {
        if (recognizer !== current || disposed) return;
        if (['ready', 'starting', 'running', 'stopping'].includes(input.phase)) modelLoaded = true;
        else if (['idle', 'loading', 'error', 'disposed'].includes(input.phase))
          modelLoaded = false;
        if (state$.value.input.phase === 'error' && ['ready', 'stopping'].includes(input.phase))
          return;
        if (input.phase === 'error') {
          report(input);
          setup?.abort();
          void observe(stop(), failure);
        } else if (
          !microphone &&
          (input.phase === 'running' || input.phase === 'ready') &&
          setup &&
          !running
        ) {
          report({ phase: 'starting' });
        } else report(input);
      },
      onLevel: level => {
        if (recognizer === current) {
          reportLevel(level);
        }
      },
      onFinal: segment => {
        if (recognizer === current && !disposed && segment.sourceId === sourceId)
          options.onFinal(segment);
      },
      onTurnEnd: id => {
        if (recognizer === current && !disposed && id === sourceId) options.onTurnEnd?.(id);
      },
      onProvisional: text => {
        if (recognizer === current && !disposed) options.onProvisional?.(text);
      },
      onStop: () => {
        if (recognizer === current && !disposed) options.onStop?.();
      },
    });
    recognizer = current;
    return current;
  };
  // Preparation happens in the click, before the gallery queue/download can consume activation.
  const prepare = () => {
    if (disposed || setup || running) return;
    if (state$.value.source === 'microphone') return;
    if (state$.value.source === 'clip' && !file) throw new Error('Choose a clip first.');
    const controller = new AbortController();
    setup = controller;
    update({ finished: false });
    report({ phase: 'starting' });
    try {
      media = dependencies.capture({
        file: state$.value.source === 'clip' ? file : undefined,
        position: state$.value.position,
        signal: controller.signal,
        onProgress: (position, duration) =>
          update({
            position: Number.isFinite(position) ? position : 0,
            duration: Number.isFinite(duration) ? duration : 0,
          }),
        onEnded: () => {
          update({ finished: state$.value.source === 'clip' });
          void observe(stop(), failure);
        },
        onError: error => {
          failure(error);
          void observe(stop(), failure);
        },
      });
    } catch (error) {
      setup = undefined;
      controller.abort();
      failure(error);
      throw error;
    }
  };
  const cancelStart = () => {
    setup?.abort();
    if (media) void observe(media.stop(), failure);
    if ((starting || loading) && !running && recognizer) {
      const current = recognizer;
      recognizer = undefined;
      modelLoaded = false;
      pendingRelease = current.dispose();
      void observe(pendingRelease, failure);
    }
  };
  const stop = (): Promise<void> => {
    if (stopping) return stopping;
    if (!running) cancelStart();
    else if (state$.value.input.phase !== 'error') report({ phase: 'stopping' });
    stopping = (async () => {
      try {
        try {
          await starting;
        } finally {
          // Even a failed audio graph must drain/release its recognizer before sink close.
          try {
            await media?.stop();
          } finally {
            media = undefined;
            try {
              await pendingRelease;
            } finally {
              pendingRelease = undefined;
              await recognizer?.stop();
              options.onStop?.();
            }
          }
        }
      } catch (error) {
        failure(error);
        throw error;
      } finally {
        running = false;
        setup?.abort();
        setup = undefined;
        sourceId = undefined;
        reportLevel(0);
        if (state$.value.input.phase !== 'error') report({ phase: 'ready' });
        stopping = undefined;
      }
    })();
    return stopping;
  };
  return {
    state$,
    prepare,
    /** Request the tab in the option's click gesture, before draining the old source. */
    requestTab: () => {
      if (disposed || pendingTab) throw new Error('Tab sharing is already being requested.');
      const controller = new AbortController();
      const capture = dependencies.capture({
        position: 0,
        signal: controller.signal,
        onProgress: (position, duration) => {
          if (media === capture) update({ position, duration });
        },
        onEnded: () => {
          if (media === capture) void observe(stop(), failure);
          else controller.abort();
        },
        onError: error => {
          if (media === capture) {
            failure(error);
            void observe(stop(), failure);
          }
        },
      });
      const pending = { controller, capture };
      pendingTab = pending;
      return {
        ready: abortable(capture.ready ?? Promise.resolve(), controller.signal),
        use: () => {
          if (disposed || controller.signal.aborted || pendingTab !== pending || setup || media)
            throw new Error('Tab sharing is no longer available.');
          pendingTab = undefined;
          setup = controller;
          media = capture;
          report({ phase: 'starting' });
        },
        release: async () => {
          if (pendingTab === pending) pendingTab = undefined;
          controller.abort();
          await capture.stop();
        },
      };
    },
    cancelStart,
    isMicrophone: () => state$.value.source === 'microphone',
    isModelLoaded: () => modelLoaded,
    captureWhileHidden: () => state$.value.source === 'tab',
    load: async () => {
      const current = getRecognizer();
      loading = true;
      try {
        await current.load();
      } catch (error) {
        if (recognizer === current) throw error;
      } finally {
        loading = false;
      }
    },
    select: async (source: AudioSource) => {
      // A file or a newly granted tab can change without changing the source kind.
      if (disposed || (source === state$.value.source && source === 'microphone')) return;
      // The gallery may already have drained this capture through its lease boundary.
      if (running || starting || stopping || setup || loading) await stop();
      // A finished stream is safe to replace on the same loaded adapter.
      if (source !== state$.value.source) {
        await recognizer?.dispose();
        recognizer = undefined;
        modelLoaded = false;
      }
      file = undefined;
      update({ source, filename: undefined, position: 0, duration: 0, finished: false });
      report({ phase: 'idle' });
    },
    setFile: (next: File) => {
      if (running || starting || disposed) return;
      file = next;
      update({ filename: next.name, position: 0, duration: 0, finished: false });
      report({ phase: 'ready' });
    },
    start: (input?: { sourceId?: string }) => {
      if (starting) return starting;
      if (running || disposed) return Promise.resolve();
      const controller = setup ?? new AbortController();
      setup = controller;
      sourceId = input?.sourceId ?? crypto.randomUUID();
      if (state$.value.source !== 'microphone') report({ phase: 'starting' });
      const current = getRecognizer();
      starting = (async () => {
        try {
          if (media?.ready) await abortable(media.ready, controller.signal);
          controller.signal.throwIfAborted();
          await abortable(current.start({ sourceId }), controller.signal);
          controller.signal.throwIfAborted();
          if (state$.value.source !== 'microphone') {
            const write = current.write;
            if (!media || !write) throw new Error('Choose the audio source again.');
            let energy = 0,
              count = 0;
            await media.start((samples, rate) => {
              if (disposed || setup !== controller || controller.signal.aborted) return;
              if (ignored) return; // Keep the tab grant while withholding new PCM from recognition.
              write(samples, rate);
              if (stopping) return;
              for (const sample of samples) energy += sample * sample;
              count += samples.length;
              if (count >= rate / 10) {
                // Match the microphone helper's RMS scale and roughly ten updates per second.
                reportLevel(Math.min(1, Math.max(0, (Math.sqrt(energy / count) - 0.003) / 0.12)));
                energy = count = 0;
              }
            });
          }
          controller.signal.throwIfAborted();
          running = true;
          report({ phase: 'running' });
        } catch (error) {
          const cancelled =
            controller.signal.aborted ||
            (state$.value.source === 'tab' &&
              error instanceof DOMException &&
              ['NotAllowedError', 'AbortError'].includes(error.name));
          if (media) await observe(media.stop(), failure);
          media = undefined;
          await observe(current.stop(), failure);
          if (!cancelled) failure(error);
          else if (state$.value.input.phase !== 'error') report({ phase: 'ready' });
          setup = undefined;
        } finally {
          starting = undefined;
        }
      })();
      return starting;
    },
    stop,
    /** Ignore a shared tab without ending its grant; already submitted PCM can still finalize. */
    setIgnored: (next: boolean) => {
      ignored = next;
      if (next) reportLevel(0);
    },
    dispose: () => {
      if (disposal) return disposal;
      if (!running) cancelStart();
      disposal = (async () => {
        try {
          try {
            if (pendingTab) {
              const { controller, capture } = pendingTab;
              pendingTab = undefined;
              controller.abort();
              await capture.stop();
            }
          } finally {
            await stop();
          }
        } finally {
          disposed = true;
          await recognizer?.dispose();
          recognizer = undefined;
          file = undefined;
          state$.complete();
        }
      })();
      return disposal;
    },
  };
};

export type AudioInput = ReturnType<typeof createAudioInput>;
