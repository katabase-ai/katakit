import { useEffect, type ReactNode } from 'react';
import { createGalleryMicrophone } from './galleryMicrophone';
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
type Microphone = ReturnType<typeof createGalleryMicrophone>['current'];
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
  const microphone = createGalleryMicrophone(() =>
    media ? media.open() : createMicrophoneStream()
  );
  let comparison: ComparisonInput | undefined;
  let sourceId: string | undefined;
  let generation = 0;
  const finishers = new Map<TranscriptionModelId, () => Promise<void>>();
  let disposed = false;
  const phase = options.onState;
  const releaseMicrophone = () => {
    media = undefined;
    sourceId = undefined;
    return microphone.disable();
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
    const instance = generation;
    const current = () => !disposed && instance === generation && comparison === second && !!ready;
    const recognizer = (choice: TranscriptionModel, sink?: ComparisonInput['sink']) => ({
      model: choice,
      onState: (state: TranscriberState, finish?: () => Promise<void>) => {
        if (!current()) return;
        if (finish) finishers.set(choice.id, finish);
        else finishers.delete(choice.id);
        if (state.status === 'error' && sourceId) {
          fail('recognition-failed', new Error(`Could not transcribe with ${choice.label}.`));
          return;
        }
        if (!loading || ready !== loading || !waiting.has(choice.id)) return;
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
        key={`${model.id}-${generation}`}
        primary={recognizer(model)}
        secondary={other && recognizer(other, second?.sink)}
        microphone={microphone.current}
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
    if (!microphone.current && !microphone.opening) return;
    const activeModels = comparison ? [model.id, comparison.model] : [model.id];
    const finish = activeModels.map(id => finishers.get(id));
    if (sourceId && (media || finish.some(Boolean))) {
      phase({ phase: 'stopping' });
      let reuse = false;
      try {
        // Close the producer, but keep readers and the outgoing source ID attached
        // until both recognizers have delivered their final segments.
        await microphone.disable();
        const results = await Promise.allSettled(finish.map(done => done?.()));
        for (const result of results) if (result.status === 'rejected') throw result.reason;
        reuse = !!ready && finish.every(Boolean);
      } finally {
        media = undefined;
        sourceId = undefined;
        if (!reuse) {
          // Published 0.3.0 has no finish. Retire its worker to isolate the next source.
          generation++;
          finishers.clear();
          ready = undefined;
          render(null);
        } else if (!disposed && ready) mount();
        options.onProvisional('');
        options.onStop();
        options.onTurnEnd();
        comparison?.sink.completeTurn?.();
        phase({ phase: reuse ? 'ready' : 'idle' });
      }
      return;
    }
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
      // Adding B requires a fresh readiness check. Removing B keeps the loaded A.
      if (next) ready = undefined;
      else if (ready) mount();
    },
    start: async (input?: { sourceId?: string; media?: GalleryMedia }) => {
      await load();
      if (disposed || !ready || microphone.current) return;
      phase({ phase: 'starting' });
      media = input?.media;
      try {
        const stream = await microphone.enable();
        if (!stream || microphone.current !== stream) return;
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
  model: TranscriptionModel;
  onState: (state: TranscriberState, finish?: () => Promise<void>) => void;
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
  const { finish }: { finish?: () => Promise<void> } & typeof transcriber = transcriber;
  useEffect(() => onState(transcriber.state, finish), [transcriber.state, finish, onState]);
  useTranscriberListeners(transcriber, {
    segment: onFinal,
    turnEnd: onTurnEnd,
    provisionalSegment: ({ text }) => onDraft(text),
    error: ({ error }) => onError(error),
  });
  return null;
};
