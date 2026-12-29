import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { createMicrophoneInput } from '@katakit/transcription/browser';
import { observe } from './mediaCapture';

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
  onEnded?: () => void;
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
  const session = microphone ? createMicrophoneInput() : undefined;
  session?.subscribe(state => {
    if (stopped) return;
    if (state.phase === 'error') options.onState?.(state);
    if (state.phase === 'ended') options.onEnded?.();
  });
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
    if (!started) return;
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
    try {
      await session?.stop();
    } finally {
      await reading;
      reading = undefined;
    }
  };
  return {
    load,
    write: (samples: Float32Array, rate: number) => {
      if (!stopped) write(samples, rate);
    },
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
        const current = await session.start();
        if (!current || stopped) return;
        const reader = current.getStream().getReader();
        reading = (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              write(value, current.sampleRate);
              if (!stopped)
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
