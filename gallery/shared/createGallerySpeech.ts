import {
  createMicrophoneTranscriber,
  defaultTranscriptionModel,
  type MicrophoneOptions,
  type MicrophoneTranscriber,
  type TranscriptionModelId,
} from '@katakit/transcription/browser';
import type { TranscriptionState } from '@katakit/transcription';
import type { GalleryEvent } from './galleryEvents';

/** Each attachment owns its conversation/runtime; the gallery owns capture and recognition. */
export type GalleryInputSink = {
  ingestSegment: MicrophoneOptions['onFinal'];
  updateProvisional: NonNullable<MicrophoneOptions['onProvisional']>;
  flush?: () => void;
  close: () => void;
};

/** An alternate input participates in the same lease, drain and navigation lifecycle. */
export type GalleryInput = MicrophoneTranscriber & {
  cancelStart?: (source?: string) => void;
  isMicrophone?: () => boolean;
  /** Alternate sources can be awaiting a browser grant before their model is loaded. */
  isModelLoaded?: () => boolean;
  captureWhileHidden?: () => boolean;
};
export type GalleryInputFactory<T extends GalleryInputSink> = (
  options: MicrophoneOptions,
  sink: T
) => GalleryInput;

type Snapshot = {
  model: TranscriptionModelId;
  input: TranscriptionState;
  level: number;
  transitioning: boolean;
  attached: boolean;
  blocked: boolean;
  /** Successful microphone start for the current model, retained only for this host session. */
  microphoneVerified: boolean;
  /** Completed model download for this selection, retained for this host session. */
  modelDownloaded: boolean;
  /** One explicit microphone start, including its download and permission handoff. */
  starting: boolean;
  error?: string;
};

/**
 * Serialize input handoffs while retaining the loaded model. Runtime factories are deferred
 * until the outgoing transcriber has drained and its sink has closed. Construction is inert.
 */
export const createGallerySpeech = ({
  createTranscriber = createMicrophoneTranscriber,
  onEvent,
  getDemoId,
}: {
  createTranscriber?: typeof createMicrophoneTranscriber;
  /** Reports model load, microphone, and recording outcomes; never recognized text. */
  onEvent?: (event: GalleryEvent) => void;
  /** The demo a recording belongs to, read when it starts so a later navigation cannot relabel it. */
  getDemoId?: () => string | undefined;
} = {}) => {
  let snapshot: Snapshot = {
    model: defaultTranscriptionModel,
    input: { phase: 'idle' },
    level: 0,
    transitioning: false,
    attached: false,
    blocked: false,
    microphoneVerified: false,
    modelDownloaded: false,
    starting: false,
  };
  let listeners: (() => void)[] = [];
  const update = (patch: Partial<Snapshot>) => {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach(listener => listener());
  };
  let queue = Promise.resolve();
  let helper: GalleryInput | undefined;
  let active:
    | {
        sink: GalleryInputSink;
        cancelled: boolean;
        createInput?: (options: MicrophoneOptions) => GalleryInput;
      }
    | undefined;
  let capture: { sink: GalleryInputSink; sourceIds: Set<string> } | undefined;
  let disposed = false;
  let wantsRecording = false;
  let pendingDisposal: Promise<void> | undefined;
  const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
  let loadStartedAt: number | undefined;
  let microphoneRequest: { demoId?: string } | undefined;
  let recording: { startedAt: number; segmentCount: number; demoId?: string } | undefined;
  /** Derives host events from one phase change. `cancelled` marks a visitor's own cancellation. */
  const reportPhase = (next: TranscriptionState, cancelled = false) => {
    if (!onEvent) return;
    const model = snapshot.model;
    const demoId = getDemoId?.();
    const errorCode = next.error ? { errorCode: next.error.code } : {};
    if (next.phase === 'loading') {
      loadStartedAt ??= performance.now();
      return;
    }
    if (loadStartedAt !== undefined) {
      onEvent({
        type: 'speechModelLoadFinished',
        model,
        outcome: cancelled ? 'cancelled' : next.phase === 'error' ? 'failed' : 'completed',
        durationMs: Math.round(performance.now() - loadStartedAt),
        ...errorCode,
        demoId,
      });
      loadStartedAt = undefined;
    }
    if (next.phase === 'starting' && (helper?.isMicrophone?.() ?? true)) {
      if (!microphoneRequest) {
        microphoneRequest = { demoId };
        onEvent({ type: 'microphoneRequested', model, demoId });
      }
      return;
    }
    if (microphoneRequest) {
      onEvent({
        type: 'microphoneAnswered',
        outcome:
          next.phase === 'running'
            ? 'granted'
            : cancelled || !next.error
              ? 'cancelled'
              : next.error.code === 'microphone-permission-denied'
                ? 'denied'
                : 'unavailable',
        ...errorCode,
        demoId: microphoneRequest.demoId,
      });
      microphoneRequest = undefined;
    }
    if (next.phase === 'running' && !recording) {
      recording = { startedAt: performance.now(), segmentCount: 0, demoId };
      onEvent({ type: 'recordingStarted', model, demoId });
    } else if (recording && !['running', 'stopping'].includes(next.phase)) {
      onEvent({
        type: 'recordingStopped',
        model,
        durationMs: Math.round(performance.now() - recording.startedAt),
        segmentCount: recording.segmentCount,
        demoId: recording.demoId,
      });
      recording = undefined;
    }
  };
  const enqueue = <T>(action: () => Promise<T>) => {
    const previous = queue;
    const operation = (async () => {
      await previous;
      update({ transitioning: true });
      try {
        return await action();
      } catch (error) {
        update({ error: message(error), microphoneVerified: false });
        return undefined;
      } finally {
        update({ transitioning: false });
      }
    })();
    queue = (async () => {
      await operation;
    })();
    return operation;
  };
  const getHelper = () => {
    if (helper) return helper;
    const current: GalleryInput = (active?.createInput ?? createTranscriber)({
      model: snapshot.model,
      onState: input => {
        if (helper === current) reportPhase(input);
        if (helper === current)
          update({
            input,
            modelDownloaded: current.isModelLoaded
              ? current.isModelLoaded()
              : ['ready', 'starting', 'running', 'stopping'].includes(input.phase) ||
                snapshot.modelDownloaded,
            microphoneVerified:
              (input.phase === 'running' && (current.isMicrophone?.() ?? true)) ||
              (input.phase !== 'error' && snapshot.microphoneVerified),
          });
      },
      onLevel: level => {
        if (helper === current) update({ level });
      },
      onFinal: segment => {
        if (helper === current && capture?.sourceIds.has(segment.sourceId)) {
          if (recording) recording.segmentCount += 1;
          capture.sink.ingestSegment(segment);
        }
      },
      onProvisional: text => {
        if (helper === current) capture?.sink.updateProvisional(text);
      },
      onStop: () => {
        if (helper === current) capture?.sink.flush?.();
      },
    });
    helper = current;
    return current;
  };
  // stop() queues behind loading in the utility. Dispose cancels a pending start immediately,
  // so navigating away during model download cannot later request microphone permission.
  const cancelLoading = () => {
    if (!helper || !['loading', 'starting'].includes(snapshot.input.phase)) return;
    if (helper.cancelStart) {
      reportPhase({ phase: 'idle' }, true);
      helper.cancelStart();
      return;
    }
    const current = helper;
    helper = undefined;
    reportPhase({ phase: 'idle' }, true);
    pendingDisposal = (async () => {
      try {
        await current.dispose();
      } catch (error) {
        update({ error: message(error), blocked: true });
      }
    })();
    update({ input: { phase: 'idle' }, level: 0, microphoneVerified: false });
  };
  const finish = async () => {
    await pendingDisposal;
    pendingDisposal = undefined;
    try {
      await helper?.stop();
    } finally {
      capture?.sink.flush?.();
      capture = undefined;
      update({ level: 0 });
    }
  };
  const releaseHelper = async () => {
    const current = helper;
    helper = undefined;
    try {
      await current?.dispose();
    } catch (error) {
      update({ blocked: true });
      throw error;
    }
    update({ input: { phase: 'idle' }, modelDownloaded: false });
  };
  const leave = async () => {
    const outgoing = active;
    try {
      await finish();
    } finally {
      try {
        if (outgoing?.createInput) {
          await releaseHelper();
        }
      } finally {
        outgoing?.sink.close();
        active = undefined;
        update({ attached: false });
      }
    }
  };
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.push(listener);
      return () => {
        listeners = listeners.filter(current => current !== listener);
      };
    },
    attach: <T extends GalleryInputSink>(create: () => T, createInput?: GalleryInputFactory<T>) => {
      const lease = { cancelled: false, sink: undefined as T | undefined };
      const ready = enqueue(async () => {
        await leave();
        if (disposed || lease.cancelled || snapshot.blocked) return undefined;
        if (createInput && helper) {
          await releaseHelper();
        }
        const sink = create();
        lease.sink = sink;
        active = {
          sink,
          cancelled: false,
          createInput: createInput && (options => createInput(options, sink)),
        };
        if (createInput) {
          try {
            getHelper();
          } catch (error) {
            sink.close();
            active = undefined;
            throw error;
          }
        }
        update({ attached: true });
        return sink;
      });
      return {
        ready,
        release: () => {
          lease.cancelled = true;
          if (lease.sink && active?.sink === lease.sink) {
            active.cancelled = true;
            update({ attached: false });
            wantsRecording = false;
            cancelLoading();
          }
          return enqueue(async () => {
            if (lease.sink && active?.sink === lease.sink) await leave();
          });
        },
      };
    },
    load: () =>
      enqueue(async () => {
        if (disposed || snapshot.blocked) return;
        update({ error: undefined });
        const current = getHelper();
        try {
          await current.load();
        } catch (error) {
          if (helper === current) throw error;
        }
      }),
    start: () => {
      wantsRecording = true;
      const requested = active;
      return enqueue(async () => {
        if (
          disposed ||
          snapshot.blocked ||
          !wantsRecording ||
          !requested ||
          active !== requested ||
          requested.cancelled
        )
          return;
        if (snapshot.input.phase === 'running') return;
        update({ error: undefined });
        const current = getHelper();
        const sourceId = crypto.randomUUID();
        capture = { sink: requested.sink, sourceIds: new Set([sourceId]) };
        update({ starting: true });
        try {
          await current.start({ sourceId });
        } catch (error) {
          if (helper === current) throw error;
        } finally {
          update({ starting: false });
        }
      });
    },
    stop: (reason?: 'tabHidden') => {
      // The first stop wins even while the transcriber is still draining a manual pause.
      if (
        reason === 'tabHidden' &&
        !helper?.captureWhileHidden?.() &&
        wantsRecording &&
        recording &&
        snapshot.input.phase === 'running'
      )
        onEvent?.({ type: 'capturePausedOnTabHidden', demoId: recording.demoId });
      if (reason === 'tabHidden' && helper?.captureWhileHidden?.()) return Promise.resolve();
      wantsRecording = false;
      if (snapshot.starting || helper?.cancelStart) cancelLoading();
      return enqueue(finish);
    },
    captureWhileHidden: () => helper?.captureWhileHidden?.() ?? false,
    // Explicit cancellation also covers preload; ordinary navigation may retain a preload.
    cancel: () => {
      wantsRecording = false;
      cancelLoading();
      return enqueue(finish);
    },
    select: (model: TranscriptionModelId) =>
      enqueue(async () => {
        if (
          disposed ||
          snapshot.blocked ||
          model === snapshot.model ||
          ['running', 'starting', 'stopping'].includes(snapshot.input.phase)
        )
          return;
        await finish();
        try {
          await helper?.dispose();
        } catch (error) {
          update({ blocked: true });
          throw error;
        }
        helper = undefined;
        update({
          model,
          input: { phase: 'idle' },
          level: 0,
          error: undefined,
          microphoneVerified: false,
          modelDownloaded: false,
        });
        onEvent?.({ type: 'speechModelChanged', model, demoId: getDemoId?.() });
        if (active?.createInput) getHelper();
      }),
    dispose: () => {
      disposed = true;
      wantsRecording = false;
      cancelLoading();
      return enqueue(async () => {
        try {
          await leave();
        } finally {
          await helper?.dispose();
          helper = undefined;
          update({
            input: { phase: 'disposed' },
            level: 0,
            microphoneVerified: false,
            modelDownloaded: false,
          });
        }
      });
    },
  };
};
