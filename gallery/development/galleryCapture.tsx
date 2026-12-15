import { useEffect, useRef, type ReactNode } from 'react';
import { moonshine, type MoonshineModelArch } from '@katakit/transcription/adapters/moonshine';
import {
  useMicrophone,
  useMicrophoneLevel,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import type { CaptureOptions } from '../shared/galleryCapture';
import { models } from '../../internal/examples/demos/transcription/src/transcription/models';
import { captureTraceEnabled, traceCapture } from './captureTrace';

export const transcriptionModels = Object.entries(models).map(([arch, label]) => ({
  id: `moonshine-${arch}`,
  label,
}));
type Microphone = ReturnType<typeof useMicrophone>;
type CaptureState = Parameters<NonNullable<CaptureOptions['onState']>>[0];
type CaptureError = NonNullable<CaptureState['error']>;

// The lease owner serializes these commands. Mount the hooks on first load, keep the
// recognizer across pauses, and release it on model replacement or host teardown.
export const createGalleryCapture = (
  options: CaptureOptions,
  render: (engine: ReactNode) => void
) => {
  const arch = (Object.keys(models) as MoonshineModelArch[]).find(
    arch => `moonshine-${arch}` === options.model
  );
  if (!arch) throw new Error(`Unknown streaming model: ${options.model}`);
  traceCapture('gallery.capture.created', { model: options.model });
  let ready: ReturnType<typeof Promise.withResolvers<void>> | undefined;
  let microphone: Microphone | undefined;
  let sourceId: string | undefined;
  let disposed = false;
  const cancelled = Promise.withResolvers<void>();
  let lastProgress = -20;
  const phase = (state: CaptureState) => {
    const progress =
      state.phase === 'loading' ? Math.round((state.progress ?? 0) * 100) : undefined;
    if (progress === undefined || progress >= lastProgress + 20 || progress === 100) {
      traceCapture('gallery.capture.phase', {
        phase: state.phase,
        progress,
        errorCode: state.error?.code,
      });
      if (progress !== undefined) lastProgress = progress;
    }
    options.onState?.(state);
  };
  let lastLevelLog = performance.now();
  let peakLevel = 0;
  let levelSamples = 0;
  const monitor = captureTraceEnabled()
    ? setInterval(() => {
        const now = performance.now();
        const delayMs = now - lastLevelLog - 2000;
        traceCapture('gallery.capture.heartbeat', {
          phase: sourceId ? 'recording' : 'idle',
          levelSamples,
          peakLevel: Number(peakLevel.toFixed(4)),
          delayMs: Math.round(delayMs),
        });
        lastLevelLog = now;
        peakLevel = 0;
        levelSamples = 0;
      }, 2000)
    : undefined;
  const fail = (code: CaptureError['code'], reason: unknown) => {
    traceCapture('gallery.capture.failed', {
      code,
      errorName: reason instanceof Error ? reason.name : 'Unknown',
    });
    const error = Object.assign(
      new Error(reason instanceof Error ? reason.message : String(reason)),
      { code }
    );
    sourceId = undefined;
    microphone?.disable();
    phase?.({ phase: 'error', error });
    ready?.reject(error);
    ready = undefined;
    render(null);
    return error;
  };
  const load = () => {
    traceCapture('gallery.capture.load', { alreadyLoading: !!ready });
    if (!ready) {
      ready = Promise.withResolvers<void>();
      phase?.({ phase: 'loading' });
      render(
        <StreamingEngine
          arch={arch}
          bind={current => {
            microphone = current;
          }}
          onLevel={level => {
            peakLevel = Math.max(peakLevel, level);
            levelSamples++;
            options.onLevel?.(level);
          }}
          onProgress={progress => {
            if (disposed) return;
            if (progress === 1) {
              phase?.({ phase: 'ready' });
              ready?.resolve();
            } else phase?.({ phase: 'loading', progress });
          }}
          onError={error => {
            if (!disposed) fail(sourceId ? 'recognition-failed' : 'model-load-failed', error);
          }}
          onFinal={segment => {
            if (sourceId) options.onFinal({ ...segment, id: crypto.randomUUID(), sourceId });
          }}
          onDraft={text => {
            if (sourceId) options.onProvisional?.(text);
          }}
        />
      );
    }
    return ready.promise;
  };
  const stop = async () => {
    traceCapture('gallery.capture.stop', { recording: !!sourceId });
    if (!sourceId) return;
    sourceId = undefined;
    microphone?.disable();
    options.onProvisional?.('');
    options.onStop?.();
    phase?.({ phase: 'ready' });
  };
  return {
    load,
    start: async (input?: { sourceId?: string }) => {
      const startedAt = performance.now();
      traceCapture('gallery.capture.start');
      await load();
      if (disposed || !microphone) return;
      phase?.({ phase: 'starting' });
      try {
        traceCapture('gallery.microphone.enable.start');
        await Promise.race([microphone.enable(), cancelled.promise]);
        traceCapture('gallery.microphone.enable.finished', {
          elapsedMs: Math.round(performance.now() - startedAt),
          enabled: microphone.enabled,
        });
        if (disposed) return;
        sourceId = input?.sourceId ?? crypto.randomUUID();
        phase?.({ phase: 'running' });
      } catch (error) {
        throw fail(
          error instanceof Error && error.name === 'NotAllowedError'
            ? 'microphone-permission-denied'
            : 'microphone-unavailable',
          error
        );
      }
    },
    stop,
    dispose: async () => {
      traceCapture('gallery.capture.dispose');
      if (monitor) clearInterval(monitor);
      disposed = true;
      cancelled.resolve();
      ready?.resolve();
      await stop();
      render(null);
    },
  };
};

const StreamingEngine = ({
  arch,
  bind,
  onProgress,
  onError,
  onLevel,
  onFinal,
  onDraft,
}: {
  arch: MoonshineModelArch;
  bind: (microphone: Microphone) => void;
  onProgress: (progress: number) => void;
  onError: (reason: Error) => void;
  onLevel?: (level: number) => void;
  onFinal: (segment: { text: string; startMs: number; endMs: number }) => void;
  onDraft: (text: string) => void;
}) => {
  const microphone = useMicrophone();
  const level = useMicrophoneLevel(microphone);
  const transcriber = useTranscriber({
    adapter: moonshine({ arch }),
    input: microphone.stream,
    sampleRate: microphone.sampleRate,
  });
  const lastTranscriberLog = useRef({ status: '', progress: -0.2 });
  useEffect(() => bind(microphone), [bind, microphone]);
  useEffect(() => {
    traceCapture('gallery.engine.microphone', {
      enabled: microphone.enabled,
      hasStream: !!microphone.stream,
      sampleRate: microphone.sampleRate,
    });
  }, [microphone.enabled, microphone.stream, microphone.sampleRate]);
  useEffect(() => onLevel?.(level ?? 0), [level, onLevel]);
  useEffect(() => {
    const status = transcriber.state.status;
    const progress = status === 'loading' ? transcriber.state.progress : undefined;
    if (
      status !== lastTranscriberLog.current.status ||
      (progress !== undefined && progress - lastTranscriberLog.current.progress >= 0.2)
    ) {
      traceCapture('gallery.engine.transcriber', { status, progress });
      lastTranscriberLog.current = { status, progress: progress ?? -0.2 };
    }
    if (transcriber.state.status === 'active') onProgress(1);
    else if (transcriber.state.status === 'loading') onProgress(transcriber.state.progress);
  }, [transcriber.state, onProgress]);
  useTranscriberListeners(transcriber, {
    segment: onFinal,
    provisionalSegment: ({ text }) => onDraft(text),
    error: ({ error }) => onError(error),
  });
  return null;
};
