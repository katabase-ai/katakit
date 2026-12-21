import { useEffect, type ReactNode } from 'react';
import { moonshine, type MoonshineModelArch } from '@katakit/transcription/adapters/moonshine';
import {
  type TranscriberState,
  useMicrophone,
  useMicrophoneLevel,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import type { CaptureOptions } from '../shared/galleryCapture';
import { models } from '../../internal/examples/demos/transcription/src/transcription/models';

export const transcriptionModels = Object.entries(models).map(([arch, label]) => ({
  id: `moonshine-${arch}`,
  label,
}));
type Microphone = ReturnType<typeof useMicrophone>;
type CaptureError = NonNullable<Parameters<NonNullable<CaptureOptions['onState']>>[0]['error']>;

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
  let ready: ReturnType<typeof Promise.withResolvers<void>> | undefined;
  let microphone: Microphone | undefined;
  let sourceId: string | undefined;
  let disposed = false;
  const cancelled = Promise.withResolvers<void>();
  const phase = options.onState;
  const fail = (code: CaptureError['code'], reason: unknown) => {
    const error = Object.assign(
      new Error(reason instanceof Error ? reason.message : String(reason)),
      { code }
    );
    sourceId = undefined;
    microphone?.disable();
    options.onTurnEnd?.();
    phase?.({ phase: 'error', error });
    ready?.reject(error);
    ready = undefined;
    render(null);
    return error;
  };
  const load = () => {
    if (!ready) {
      ready = Promise.withResolvers<void>();
      phase?.({ phase: 'loading' });
      render(
        <StreamingEngine
          arch={arch}
          bind={current => {
            microphone = current;
          }}
          onLevel={options.onLevel}
          onState={state => {
            if (disposed) return;
            if (state.status === 'loading') {
              // Download completion can precede recognizer initialization.
              phase?.({ phase: 'loading', progress: state.progress });
            } else if (state.status === 'active') {
              phase?.({ phase: 'ready' });
              ready?.resolve();
            } else if (state.status === 'error') {
              fail('model-load-failed', new Error('The speech model could not load. Try again.'));
            }
          }}
          onError={error => {
            if (!disposed) fail(sourceId ? 'recognition-failed' : 'model-load-failed', error);
          }}
          onFinal={segment => {
            if (sourceId) options.onFinal({ ...segment, id: crypto.randomUUID(), sourceId });
          }}
          onTurnEnd={options.onTurnEnd}
          onDraft={text => {
            if (sourceId) options.onProvisional?.(text);
          }}
        />
      );
    }
    return ready.promise;
  };
  const stop = async () => {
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
      await load();
      if (disposed || !microphone) return;
      phase?.({ phase: 'starting' });
      try {
        await Promise.race([microphone.enable(), cancelled.promise]);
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
  onState,
  onError,
  onLevel,
  onFinal,
  onTurnEnd,
  onDraft,
}: {
  arch: MoonshineModelArch;
  bind: (microphone: Microphone) => void;
  onState: (state: TranscriberState) => void;
  onError: (reason: Error) => void;
  onLevel?: (level: number) => void;
  onFinal: (segment: { text: string; startMs: number; endMs: number }) => void;
  onTurnEnd?: () => void;
  onDraft: (text: string) => void;
}) => {
  const microphone = useMicrophone();
  const level = useMicrophoneLevel(microphone);
  const transcriber = useTranscriber({
    adapter: moonshine({ arch }),
    input: microphone,
    sampleRate: microphone.sampleRate,
  });
  useEffect(() => bind(microphone), [bind, microphone]);
  useEffect(() => onLevel?.(level ?? 0), [level, onLevel]);
  useEffect(() => onState(transcriber.state), [transcriber.state, onState]);
  useTranscriberListeners(transcriber, {
    segment: onFinal,
    turnEnd: onTurnEnd,
    provisionalSegment: ({ text }) => onDraft(text),
    error: ({ error }) => onError(error),
  });
  return null;
};
