import { useEffect, type ReactNode } from 'react';
import { createGalleryInputSession } from './galleryInputSession';
import { createMicrophoneStream } from '@katakit/transcription/browser';
import * as transcriptionReact from '@katakit/transcription/react';
import {
  type TranscriberState,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';
import type { ComparisonInput, GalleryTranscriber } from './createGallerySpeech';
import type { GalleryMedia } from './galleryMedia';
import {
  transcriptionModels,
  type TranscriptionModel,
} from '../../examples/demos/transcription/src/ui/TranscriptionModel';

export { transcriptionModels };
// The 0.3.0 level hook already accepts any stream with getLevel.
const levels: typeof transcriptionReact & {
  useAudioLevel?: typeof transcriptionReact.useMicrophoneLevel;
} = transcriptionReact;
const useAudioLevel =
  'useAudioLevel' in levels && levels.useAudioLevel
    ? levels.useAudioLevel
    : levels.useMicrophoneLevel;
type Stream = ReturnType<typeof createGalleryInputSession>['current'];
type Drain = () => Promise<void>;
export type TranscriptionModelId = TranscriptionModel['id'];
export type CaptureError = Error & {
  code:
    | 'model-load-failed'
    | 'recognition-failed'
    | 'microphone-permission-denied'
    | 'microphone-unavailable'
    | 'unsupported-environment'
    | 'cross-origin-isolation-required';
};

/** Host phases include permission and recording, independent of recognizer readiness. */
export type CaptureState = {
  phase: 'idle' | 'loading' | 'ready' | 'starting' | 'running' | 'stopping' | 'error' | 'disposed';
  progress?: number;
  error?: CaptureError;
};
export type CaptureOptions = {
  model: TranscriptionModelId;
  onState: (state: CaptureState) => void;
  onLevel: (level: number) => void;
  onFinal: (segment: {
    id: string;
    sourceId: string;
    text: string;
    startMs?: number;
    endMs?: number;
  }) => void;
  onProvisional: (text: string) => void;
  onTurnEnd: () => void;
  onStop: () => void;
};

// The lease owner serializes these commands. Mount the hooks on first load, keep the
// recognizer across pauses, and release it on model replacement or host teardown.
export const createGalleryCapture = (
  options: CaptureOptions,
  render: (engine: ReactNode) => void
): GalleryTranscriber => {
  const model = transcriptionModels.find(choice => choice.id === options.model);
  if (!model) throw new Error(`Unknown streaming model: ${options.model}`);
  let ready: ReturnType<typeof Promise.withResolvers<void>> | undefined;
  let media: GalleryMedia | undefined;
  const session = createGalleryInputSession(() =>
    media ? media.open() : createMicrophoneStream()
  );
  let comparison: ComparisonInput | undefined;
  const drains = new Set<Drain>();
  let sourceId: string | undefined;
  let disposed = false;
  const phase = options.onState;
  const releaseInput = async () => {
    const recording = sourceId;
    media = undefined;
    try {
      const readers = [...drains];
      try {
        await session.disable();
      } finally {
        await Promise.all(readers.map(drain => drain()));
      }
    } finally {
      if (sourceId === recording) sourceId = undefined;
    }
  };
  const fail = (code: CaptureError['code'], reason: unknown) => {
    const error = Object.assign(
      new Error(reason instanceof Error ? reason.message : String(reason)),
      { code }
    );
    void (async () => {
      try {
        await releaseInput();
      } catch {
        // Preserve the original capture failure reported below.
      }
    })();
    options.onStop();
    options.onTurnEnd();
    comparison?.sink.completeTurn?.();
    phase({ phase: 'error', error });
    ready?.reject(error);
    ready = undefined;
    render(null);
    return error;
  };
  const mount = (loading?: typeof ready) => {
    const second = comparison;
    const other = transcriptionModels.find(choice => choice.id === second?.model);
    if (second && !other) throw new Error(`Unknown streaming model: ${second.model}`);
    const waiting = new Set([model.id, ...(other ? [other.id] : [])]);
    const current = () => (!disposed || !!sourceId) && comparison === second && !!ready;
    const recognizer = (choice: TranscriptionModel, sink?: ComparisonInput['sink']) => ({
      drains,
      model: choice,
      onState: (state: TranscriberState) => {
        if (current() && sourceId && state.status === 'error') {
          fail('recognition-failed', new Error(`Could not transcribe with ${choice.label}.`));
          return;
        }
        if (!current() || !loading || ready !== loading || !waiting.has(choice.id)) return;
        if (state.status === 'loading' && !second) {
          phase({ phase: 'loading', progress: state.progress });
        } else if (state.status === 'active') {
          // Both workers must be accepting audio before we ask for microphone permission.
          waiting.delete(choice.id);
          if (!waiting.size) {
            phase({ phase: 'ready' });
            loading.resolve();
          }
        } else if (state.status === 'error') {
          fail('model-load-failed', new Error(`Could not load ${choice.label}. Try again.`));
        }
      },
      onError: (error: Error) => {
        if (current()) fail(sourceId ? 'recognition-failed' : 'model-load-failed', error);
      },
      onFinal: (segment: { text: string; startMs: number; endMs: number }) => {
        if (current() && sourceId)
          (sink ? sink.ingestSegment : options.onFinal)({
            ...segment,
            id: crypto.randomUUID(),
            sourceId,
          });
      },
      onTurnEnd: () => {
        if (current()) (sink ? sink.completeTurn : options.onTurnEnd)?.();
      },
      onDraft: (text: string) => {
        if (current() && sourceId) (sink ? sink.updateProvisional : options.onProvisional)(text);
      },
    });
    render(
      <StreamingEngine
        key={model.id}
        primary={recognizer(model)}
        secondary={other && recognizer(other, second?.sink)}
        stream={session.current}
        onLevel={options.onLevel}
      />
    );
  };
  const load = () => {
    if (!ready) {
      ready = Promise.withResolvers<void>();
      phase({ phase: 'loading' });
      mount(ready);
    }
    return ready.promise;
  };
  const stop = async () => {
    if (!session.current && !session.opening) return;
    try {
      await releaseInput();
    } finally {
      if (!disposed) mount();
      options.onProvisional('');
      options.onStop();
    }
    phase({ phase: 'ready' });
  };
  return {
    load,
    setComparison: (next: ComparisonInput | undefined) => {
      if (next?.sink === comparison?.sink && next?.model === comparison?.model) return;
      comparison = next;
      // Adding B requires a fresh readiness check. Removing B keeps the loaded A.
      if (next) ready = undefined;
      else if (ready) mount();
    },
    start: async (input?: { sourceId?: string; media?: GalleryMedia }) => {
      await load();
      if (disposed || !ready || session.current) return;
      phase({ phase: 'starting' });
      media = input?.media;
      try {
        const stream = await session.enable();
        if (!stream || session.current !== stream) return;
      } catch (error) {
        if (disposed || !ready) return;
        throw fail(
          input?.media
            ? 'recognition-failed'
            : error instanceof Error && error.name === 'NotAllowedError'
              ? 'microphone-permission-denied'
              : 'microphone-unavailable',
          error
        );
      }
      sourceId = input?.sourceId ?? crypto.randomUUID();
      mount();
      phase({ phase: 'running' });
    },
    stop,
    dispose: async () => {
      disposed = true;
      ready?.resolve();
      try {
        await stop();
      } finally {
        render(null);
      }
    },
  };
};

type RecognizerProps = {
  drains: Set<Drain>;
  model: TranscriptionModel;
  onState: (state: TranscriberState) => void;
  onError: (reason: Error) => void;
  onFinal: (segment: { text: string; startMs: number; endMs: number }) => void;
  onTurnEnd?: () => void;
  onDraft: (text: string) => void;
};

const StreamingEngine = ({
  primary,
  secondary,
  stream,
  onLevel,
}: {
  primary: RecognizerProps;
  secondary?: RecognizerProps;
  stream?: Stream;
  onLevel?: (level: number) => void;
}) => {
  const level = useAudioLevel(stream);
  useEffect(() => onLevel?.(level ?? 0), [level, onLevel]);
  return (
    <>
      <Recognizer {...primary} stream={stream} />
      {secondary && <Recognizer key={secondary.model.id} {...secondary} stream={stream} />}
    </>
  );
};

const Recognizer = ({
  model,
  stream,
  drains,
  onState,
  onFinal,
  onTurnEnd,
  onDraft,
  onError,
}: RecognizerProps & { stream?: Stream }) => {
  const transcriber = useTranscriber({
    adapter: model.adapter(),
    input: stream,
    sampleRate: stream?.sampleRate,
  });
  // The published 0.3.0 hook lacks drain. Keep both comparison readers attached
  // through the final worklet messages when the installed hook supports it.
  const { drain }: { drain?: Drain } & typeof transcriber = transcriber;
  useEffect(() => {
    if (!drain) return;
    drains.add(drain);
    return () => {
      drains.delete(drain);
    };
  }, [drain, drains]);
  useEffect(() => onState(transcriber.state), [transcriber.state, onState]);
  useTranscriberListeners(transcriber, {
    segment: onFinal,
    turnEnd: onTurnEnd,
    provisionalSegment: ({ text }) => onDraft(text),
    error: ({ error }) => onError(error),
  });
  return null;
};
