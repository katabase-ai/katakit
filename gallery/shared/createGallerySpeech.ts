import type { GalleryEvent } from './galleryEvents';
import type { GalleryMedia } from './galleryMedia';
import type { CaptureOptions, CaptureState, TranscriptionModelId } from './galleryCapture';

/** Every visit closes before the next one starts. A visit that captures its
 * own audio also releases it when the host hides the tab. */
export type GalleryVisit = {
  close: () => void | Promise<void>;
  stopCapture?: () => void;
};

/** Visits that consume transcripts delegate capture and recognition to the gallery. */
export type GalleryInputSink = GalleryVisit & {
  ingestSegment: CaptureOptions['onFinal'];
  updateProvisional: CaptureOptions['onProvisional'];
  completeTurn?: () => void;
  flush?: () => void;
  /** Optional second transcript for the same recording. The visit closes both logs. */
  comparison?: Pick<GalleryInputSink, 'ingestSegment' | 'updateProvisional' | 'completeTurn'>;
};

const consumesSpeech = (visit: GalleryVisit): visit is GalleryInputSink =>
  'ingestSegment' in visit && 'updateProvisional' in visit;

export type ComparisonInput = {
  model: TranscriptionModelId;
  sink: NonNullable<GalleryInputSink['comparison']>;
};

export type GalleryTranscriber = {
  load: () => Promise<void>;
  start: (input?: { sourceId?: string; media?: GalleryMedia }) => Promise<void>;
  stop: () => Promise<void>;
  dispose: () => Promise<void>;
  /** Streaming hosts can attach a second recognizer for just one visit. */
  setComparison?: (input: ComparisonInput | undefined) => void;
};

type Snapshot = {
  model: TranscriptionModelId;
  comparisonModel?: TranscriptionModelId;
  input: CaptureState;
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
  createTranscriber,
  defaultModel = 'moonshine-small',
  onDefaultModelChange,
  onEvent,
  getDemoId,
}: {
  createTranscriber: (options: CaptureOptions) => GalleryTranscriber;
  defaultModel?: TranscriptionModelId;
  onDefaultModelChange?: (model: TranscriptionModelId) => void;
  /** Reports model load, microphone, and recording outcomes; never recognized text. */
  onEvent?: (event: GalleryEvent) => void;
  /** The demo a recording belongs to, read when it starts so a later navigation cannot relabel it. */
  getDemoId?: () => string | undefined;
}) => {
  let snapshot: Snapshot = {
    model: defaultModel,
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
  let helper: GalleryTranscriber | undefined;
  let media: GalleryMedia | undefined;
  let waitingForMedia: (() => void) | undefined;
  const releaseMedia = () => {
    const previous = media;
    media = undefined;
    return previous?.stop();
  };
  let active: { visit: GalleryVisit; sink?: GalleryInputSink; cancelled: boolean } | undefined;
  let capture: { sink: GalleryInputSink; sourceId: string } | undefined;
  // A boundary may arrive after pause. Keep it with the visit that received the final.
  let pendingTurn: GalleryInputSink | undefined;
  const completeTurn = () => {
    const sink = pendingTurn;
    pendingTurn = undefined;
    sink?.completeTurn?.();
  };
  let disposed = false;
  let wantsRecording = false;
  let pendingDisposal: Promise<void> | undefined;
  const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
  let loadStartedAt: number | undefined;
  let microphoneRequest: { demoId?: string } | undefined;
  let recording: { startedAt: number; segmentCount: number; demoId?: string } | undefined;
  /** Derives host events from one phase change. `cancelled` marks a visitor's own cancellation. */
  const reportPhase = (next: CaptureState, cancelled = false) => {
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
    if (next.phase === 'starting' && !media) {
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
    const current = createTranscriber({
      model: snapshot.model,
      onState: input => {
        if (helper === current) reportPhase(input);
        if (helper === current && media && input.phase === 'error') {
          void enqueue(finish);
          update({ level: 0 });
        }
        if (helper === current)
          update({
            input,
            modelDownloaded:
              ['ready', 'starting', 'running', 'stopping'].includes(input.phase) ||
              snapshot.modelDownloaded,
            microphoneVerified:
              (input.phase === 'running' && !media) ||
              (input.phase !== 'error' && snapshot.microphoneVerified),
          });
      },
      onLevel: level => {
        if (helper === current) update({ level });
      },
      onFinal: segment => {
        if (helper === current && capture?.sourceId === segment.sourceId) {
          if (recording) recording.segmentCount += 1;
          pendingTurn = capture.sink;
          capture.sink.ingestSegment(segment);
        }
      },
      onTurnEnd: () => {
        if (helper === current) completeTurn();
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
  const forVisit = () => {
    const current = getHelper();
    if (active?.sink?.comparison && snapshot.comparisonModel) {
      if (!current.setComparison) throw new Error('This host cannot run two speech models.');
      current.setComparison({
        model: snapshot.comparisonModel,
        sink: active.sink.comparison,
      });
    }
    return current;
  };
  // stop() queues behind loading in the utility. Dispose cancels a pending start immediately,
  // so navigating away during model download cannot later request microphone permission.
  const cancelLoading = () => {
    if (waitingForMedia) {
      waitingForMedia();
      return;
    }
    if (!helper || !['loading', 'starting'].includes(snapshot.input.phase)) return;
    const current = helper;
    helper = undefined;
    if (!active?.cancelled) {
      completeTurn();
      active?.sink?.comparison?.completeTurn?.();
    }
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
      try {
        await releaseMedia();
      } finally {
        capture?.sink.flush?.();
        capture = undefined;
        update({ level: 0 });
      }
    }
  };
  const replaceModel = async (model: TranscriptionModelId) => {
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
  };
  const leave = async () => {
    const outgoing = active;
    try {
      await finish();
    } finally {
      pendingTurn = undefined;
      if (outgoing?.sink?.comparison) helper?.setComparison?.(undefined);
      await outgoing?.visit.close();
      active = undefined;
      update({ attached: false, comparisonModel: undefined });
      // Model A is an experiment scoped to the comparison visit.
      if (!disposed && outgoing?.sink?.comparison && snapshot.model !== defaultModel)
        await replaceModel(defaultModel);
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
    attach: <T extends GalleryVisit>(create: () => T) => {
      const lease = { cancelled: false, visit: undefined as T | undefined };
      const ready = enqueue(async () => {
        await leave();
        if (disposed || lease.cancelled || snapshot.blocked) return undefined;
        const visit = create();
        lease.visit = visit;
        const sink = consumesSpeech(visit) ? visit : undefined;
        active = { visit, sink, cancelled: false };
        update({
          attached: true,
          comparisonModel: sink?.comparison
            ? snapshot.model === 'vosk'
              ? 'moonshine-small'
              : 'vosk'
            : undefined,
        });
        return visit;
      });
      return {
        ready,
        release: () => {
          lease.cancelled = true;
          if (lease.visit && active?.visit === lease.visit) {
            active.cancelled = true;
            update({ attached: false });
            wantsRecording = false;
            cancelLoading();
          }
          return enqueue(async () => {
            if (lease.visit && active?.visit === lease.visit) await leave();
          });
        },
      };
    },
    load: (visit?: GalleryVisit) =>
      enqueue(async () => {
        if (disposed || snapshot.blocked) return;
        if (active && !active.sink) return;
        if (visit && (active?.visit !== visit || active.cancelled)) return;
        update({ error: undefined });
        const current = forVisit();
        try {
          await current.load();
        } catch (error) {
          if (helper === current) throw error;
        }
      }),
    start: (source?: GalleryMedia) => {
      const requested = active;
      const sink = requested?.sink;
      if (!sink) return source?.stop() ?? Promise.resolve();
      if (source) {
        if (
          !active ||
          active.cancelled ||
          disposed ||
          snapshot.blocked ||
          snapshot.transitioning ||
          snapshot.input.phase === 'running' ||
          media
        ) {
          return source.stop();
        }
        media = source;
        source.onEnded = error => {
          if (media !== source) return;
          wantsRecording = false;
          if (snapshot.starting) cancelLoading();
          if (error) update({ error: message(error) });
          void enqueue(finish);
        };
      }
      wantsRecording = true;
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
        if (source) {
          const previousInput = snapshot.input;
          const mediaCancelled = Promise.withResolvers<void>();
          waitingForMedia = mediaCancelled.resolve;
          update({ starting: true, input: { phase: 'starting' } });
          try {
            await Promise.race([source.ready, mediaCancelled.promise]);
          } catch (error) {
            update({ starting: false, input: previousInput });
            await releaseMedia();
            if (error instanceof Error && error.name === 'NotAllowedError') return;
            throw error;
          } finally {
            waitingForMedia = undefined;
          }
          if (!wantsRecording || requested.cancelled || disposed || media !== source) {
            update({ starting: false, input: previousInput });
            return;
          }
        }
        try {
          const current = forVisit();
          capture = { sink, sourceId: crypto.randomUUID() };
          update({ starting: true });
          await current.start({ sourceId: capture.sourceId, ...(source && { media: source }) });
        } catch (error) {
          if (source) {
            await releaseMedia();
            if (snapshot.input.phase === 'starting') update({ input: { phase: 'idle' } });
          }
          if (wantsRecording && !requested.cancelled) throw error;
        } finally {
          update({ starting: false });
        }
      });
    },
    stop: (reason?: 'tabHidden') => {
      active?.visit.stopCapture?.();
      // The first stop wins even while the transcriber is still draining a manual pause.
      if (
        reason === 'tabHidden' &&
        wantsRecording &&
        recording &&
        snapshot.input.phase === 'running'
      )
        onEvent?.({ type: 'capturePausedOnTabHidden', demoId: recording.demoId });
      wantsRecording = false;
      if (snapshot.starting) cancelLoading();
      return enqueue(finish);
    },
    // Explicit cancellation also covers a download from developer settings.
    cancel: () => {
      wantsRecording = false;
      cancelLoading();
      return enqueue(finish);
    },
    select: (model: TranscriptionModelId, panel: 'primary' | 'comparison' = 'primary') =>
      enqueue(async () => {
        if (
          disposed ||
          snapshot.blocked ||
          model === snapshot.model ||
          model === snapshot.comparisonModel ||
          (panel === 'comparison' && !active?.sink?.comparison) ||
          ['running', 'starting', 'stopping'].includes(snapshot.input.phase)
        )
          return;
        await finish();
        active?.sink?.comparison?.completeTurn?.();
        if (panel === 'comparison') {
          helper?.setComparison?.(undefined);
          update({
            comparisonModel: model,
            error: undefined,
            input: snapshot.input.phase === 'error' ? { phase: 'idle' } : snapshot.input,
          });
          return;
        }
        completeTurn();
        await replaceModel(model);
        if (!active?.sink?.comparison) {
          defaultModel = model;
          onDefaultModelChange?.(model);
        }
        onEvent?.({ type: 'speechModelChanged', model, demoId: getDemoId?.() });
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
