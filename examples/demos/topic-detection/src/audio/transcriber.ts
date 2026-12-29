import { moonshine } from '@katakit/transcription/adapters/moonshine';
import * as browser from '@katakit/transcription/browser';
import { observe } from './mediaCapture';

// npm 0.3.0 predates createMicrophoneSession. Standalone commands are serialized
// except for cancellation, so the fallback only needs to own one pending grant.
const microphoneSession = () => {
  type Stream = Awaited<ReturnType<typeof browser.createMicrophoneStream>>;
  let stream: Stream | undefined;
  let pending: ReturnType<typeof Promise.withResolvers<undefined>> | undefined;
  const fallback = {
    enable: () => {
      const request = Promise.withResolvers<undefined>();
      pending = request;
      const open = async () => {
        const grant = await browser.createMicrophoneStream();
        if (pending !== request) {
          await grant.stop();
          return undefined;
        }
        stream = grant;
        return grant;
      };
      return Promise.race([open(), request.promise]);
    },
    disable: async () => {
      pending?.resolve(undefined);
      pending = undefined;
      const current = stream;
      stream = undefined;
      await current?.stop();
    },
  };
  const api: typeof browser & { createMicrophoneSession?: () => typeof fallback } = browser;
  return 'createMicrophoneSession' in api && api.createMicrophoneSession
    ? api.createMicrophoneSession()
    : fallback;
};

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
  const session = microphone ? microphoneSession() : undefined;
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
    if (disposed || (stopped && !session) || !started) return;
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
    await session?.disable();
    await reading;
    reading = undefined;
  };
  return {
    load,
    write,
    start: async ({ sourceId: id }: { sourceId?: string } = {}) => {
      if (disposed) return;
      if (stopping) await stopping;
      stopped = false;
      accepting = true;
      sourceId = id ?? crypto.randomUUID();
      options.onState?.({ phase: 'starting' });
      await load();
      if (stopped) return;
      if (session) {
        const current = await session.enable();
        if (!current || stopped) return;
        const reader = current.getStream().getReader();
        reading = (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done || disposed) break;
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
      let reuse = false;
      if (!loaded) controller.abort();
      stopping = (async () => {
        try {
          try {
            await stopCapture();
          } finally {
            try {
              await pendingAudio;
              // Older published adapters require a fresh worker for isolation.
              if (started && 'finish' in started && typeof started.finish === 'function') {
                await started.finish();
                reuse = true;
              }
            } finally {
              if (!reuse) controller.abort();
            }
          }
        } finally {
          accepting = false;
          if (!disposed) {
            if (!reuse) {
              adapter = moonshine({ arch: 'small' }).create();
              controller = new AbortController();
              started = undefined;
              loaded = false;
              loading = undefined;
              listen();
            }
            pendingAudio = Promise.resolve();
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
