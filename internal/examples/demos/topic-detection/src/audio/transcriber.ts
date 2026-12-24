import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { createMicrophoneStream } from '@katakit/transcription/browser';
import { abortable, observe } from './mediaCapture';

export type TranscriptionState = {
  phase: 'idle' | 'loading' | 'ready' | 'starting' | 'running' | 'stopping' | 'error';
  progress?: number;
  error?: Error;
};
export type TranscriptionSegment = {
  sourceId: string;
  id: string;
  text: string;
  startMs?: number;
  endMs?: number;
};
export type MicrophoneOptions = {
  onFinal: (segment: TranscriptionSegment) => void;
  onTurnEnd?: (sourceId: string) => void;
  onState?: (state: TranscriptionState) => void;
  onProvisional?: (text: string) => void;
  onLevel?: (level: number) => void;
  onStop?: () => void;
};

/** One recognizer per capture; resource ownership is independent of the topic runtime. */
const createTranscriber = (options: MicrophoneOptions, microphone: boolean) => {
  let loaded = false;
  let stopped = false;
  let accepting = true;
  let stopping: Promise<void> | undefined;
  let disposed = false;
  let loading: Promise<void> | undefined;
  let capture: Awaited<ReturnType<typeof createMicrophoneStream>> | undefined;
  let pendingCapture: Promise<Awaited<ReturnType<typeof createMicrophoneStream>>> | undefined;
  let waitController: AbortController | undefined;
  let reading: Promise<void> | undefined;
  let sourceId = '';
  let adapter = moonshine({ arch: 'small' }).create();
  let controller = new AbortController();
  let started: Awaited<ReturnType<typeof adapter.start>> | undefined;
  let pendingAudio = Promise.resolve();
  const onSegment = ({
    text,
    startMs,
    endMs,
  }: {
    text: string;
    startMs: number;
    endMs: number;
  }) => {
    if (accepting) options.onFinal({ text, startMs, endMs, sourceId, id: crypto.randomUUID() });
  };
  const listen = () => {
    adapter.emitter.on('segment', onSegment);
    adapter.emitter.on('turnEnd', () => {
      if (accepting) options.onTurnEnd?.(sourceId);
    });
    adapter.emitter.on('provisionalSegment', ({ text }) => {
      if (!stopped) options.onProvisional?.(text);
    });
    adapter.emitter.on('loading', ({ loaded: bytes, total }) => {
      if (!stopped) options.onState?.({ phase: 'loading', progress: total ? bytes / total : 0 });
    });
    adapter.emitter.on('error', ({ error }) => {
      if (!stopped) options.onState?.({ phase: 'error', error });
    });
  };
  listen();
  const load = () => {
    if (loaded) return Promise.resolve();
    if (loading) return loading;
    options.onState?.({ phase: 'loading' });
    loading = (async () => {
      started = await adapter.start(controller.signal);
      if (!stopped) {
        loaded = true;
        options.onState?.({ phase: 'ready' });
      }
    })();
    return loading;
  };
  const write = (samples: Float32Array, rate: number) => {
    if (stopped || !started) return;
    const previous = pendingAudio;
    const current = (async () => {
      await previous;
      await started!.addAudioChunk(samples, rate);
    })();
    pendingAudio = current;
    void observe(current, error => {
      if (!stopped)
        options.onState?.({
          phase: 'error',
          error: error instanceof Error ? error : new Error(String(error)),
        });
    });
  };
  const stopCapture = async () => {
    const current = capture;
    capture = undefined;
    // Browser permission dialogs cannot be cancelled. Release a late grant without waiting for it.
    if (pendingCapture && !current) {
      const pending = pendingCapture;
      void (async () => {
        try {
          const grant = await pending;
          await grant.stop();
        } catch {
          // A denied or cancelled browser picker has no grant to release.
        }
      })();
    }
    if (current) await current.stop();
    await reading;
    reading = undefined;
    pendingCapture = undefined;
  };
  return {
    load,
    write,
    start: async ({ sourceId: id }: { sourceId?: string } = {}) => {
      if (disposed) return;
      if (stopping) await stopping;
      stopped = false;
      accepting = true;
      waitController = new AbortController();
      sourceId = id ?? crypto.randomUUID();
      // Request microphone permission in the originating user gesture, before model loading.
      if (microphone) pendingCapture = createMicrophoneStream();
      options.onState?.({ phase: 'starting' });
      await load();
      if (stopped) return;
      if (microphone) {
        const current = await abortable(pendingCapture!, waitController.signal);
        capture = current;
        if (stopped) {
          await current.stop();
          return;
        }
        const reader = current.getStream().getReader();
        reading = (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done || stopped) break;
              write(value, current.sampleRate);
              options.onLevel?.(Math.min(1, Math.max(0, (current.getLevel() - 0.003) / 0.12)));
            }
          } finally {
            reader.releaseLock();
          }
        })();
        void (async () => {
          try {
            await reading;
          } catch (error) {
            if (!stopped)
              options.onState?.({
                phase: 'error',
                error: error instanceof Error ? error : new Error(String(error)),
              });
          }
        })();
      }
      options.onState?.({ phase: 'running' });
    },
    stop: () => {
      if (stopping) return stopping;
      if (stopped) return Promise.resolve();
      options.onState?.({ phase: 'stopping' });
      stopped = true;
      waitController?.abort();
      if (!loaded) controller.abort();
      stopping = (async () => {
        try {
          try {
            await stopCapture();
          } finally {
            try {
              await pendingAudio;
            } finally {
              controller.abort();
            }
          }
        } finally {
          accepting = false;
          if (!disposed) {
            adapter = moonshine({ arch: 'small' }).create();
            controller = new AbortController();
            started = undefined;
            pendingAudio = Promise.resolve();
            loaded = false;
            loading = undefined;
            listen();
            options.onProvisional?.('');
            options.onStop?.();
            options.onState?.({ phase: 'ready' });
          }
          stopping = undefined;
        }
      })();
      return stopping;
    },
    dispose: async () => {
      disposed = true;
      stopped = true;
      waitController?.abort();
      try {
        await stopCapture();
      } finally {
        try {
          await pendingAudio;
        } finally {
          controller.abort();
          accepting = false;
        }
      }
    },
  };
};

export const createMicrophoneTranscriber = (options: MicrophoneOptions) =>
  createTranscriber(options, true);
export const createBrowserTranscriber = (options: MicrophoneOptions) =>
  createTranscriber(options, false);
