import { useEffect, type ReactNode } from 'react';
import { createMicrophoneStream } from '@katakit/transcription/browser';
import {
  type TranscriberState,
  useMicrophoneLevel,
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
type Microphone = Awaited<ReturnType<typeof createMicrophoneStream>>;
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
  let microphone: Microphone | undefined;
  let comparison: ComparisonInput | undefined;
  let sourceId: string | undefined;
  let disposed = false;
  let opening: ReturnType<typeof Promise.withResolvers<void>> | undefined;
  const phase = options.onState;
  const releaseMicrophone = () => {
    opening?.resolve();
    opening = undefined;
    sourceId = undefined;
    const stream = microphone;
    microphone = undefined;
    return stream?.stop();
  };
  const fail = (code: CaptureError['code'], reason: unknown) => {
    const error = Object.assign(
      new Error(reason instanceof Error ? reason.message : String(reason)),
      { code }
    );
    void releaseMicrophone();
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
    const current = () => !disposed && comparison === second && !!ready;
    const recognizer = (choice: TranscriptionModel, sink?: ComparisonInput['sink']) => ({
      model: choice,
      onState: (state: TranscriberState) => {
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
        microphone={microphone}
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
    if (!microphone && !opening) return;
    const closing = releaseMicrophone();
    if (!disposed) mount();
    options.onProvisional('');
    options.onStop();
    await closing;
    phase({ phase: 'ready' });
  };
  return {
    load,
    setComparison: (next: ComparisonInput | undefined) => {
      if (next?.sink === comparison?.sink && next?.model === comparison?.model) return;
      comparison = next;
      // Adding B defers its download to Start. Removing B leaves the loaded A in place.
      if (next) ready = undefined;
      else if (ready) mount();
    },
    start: async (input?: { sourceId?: string; media?: GalleryMedia }) => {
      await load();
      if (disposed || !ready || microphone) return;
      phase({ phase: 'starting' });
      const request = Promise.withResolvers<void>();
      opening = request;
      // The browser permission prompt can outlive the visit. Keep ownership here so
      // a late grant can be stopped even after the React engine has unmounted.
      const open = async () => {
        const stream = input?.media ? await input.media.open() : await createMicrophoneStream();
        if (opening !== request) return stream.stop();
        microphone = stream;
        sourceId = input?.sourceId ?? crypto.randomUUID();
        mount();
        phase({ phase: 'running' });
      };
      try {
        await Promise.race([open(), request.promise]);
      } catch (error) {
        if (opening !== request) return;
        throw fail(
          input?.media
            ? 'recognition-failed'
            : error instanceof Error && error.name === 'NotAllowedError'
              ? 'microphone-permission-denied'
              : 'microphone-unavailable',
          error
        );
      } finally {
        if (opening === request) opening = undefined;
      }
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
  microphone,
  onLevel,
}: {
  primary: RecognizerProps;
  secondary?: RecognizerProps;
  microphone?: Microphone;
  onLevel?: (level: number) => void;
}) => {
  const level = useMicrophoneLevel(microphone);
  useEffect(() => onLevel?.(level ?? 0), [level, onLevel]);
  return (
    <>
      <Recognizer {...primary} microphone={microphone} />
      {secondary && <Recognizer key={secondary.model.id} {...secondary} microphone={microphone} />}
    </>
  );
};

const Recognizer = ({
  model,
  microphone,
  onState,
  onFinal,
  onTurnEnd,
  onDraft,
  onError,
}: RecognizerProps & { microphone?: Microphone }) => {
  const transcriber = useTranscriber({
    adapter: model.adapter(),
    input: microphone,
    sampleRate: microphone?.sampleRate,
  });
  useEffect(() => onState(transcriber.state), [transcriber.state, onState]);
  useTranscriberListeners(transcriber, {
    segment: onFinal,
    turnEnd: onTurnEnd,
    provisionalSegment: ({ text }) => onDraft(text),
    error: ({ error }) => onError(error),
  });
  return null;
};
