import { EventLogPlugin, makeKatakit, property } from '@katakit/core';
import { BehaviorSubject, combineLatest, map } from 'rxjs';
import {
  CleanupPlugin,
  isSegment,
  readCleanupEvent,
  segmentKey,
  type CleanupSegment,
} from './cleanupPlugin';
import {
  CleanupError,
  createCleanupRequest,
  readCleanup,
  type CleanupConnect,
} from './cleanupModel';
import type { CleanupPreset } from './presets';

type Request = { phase: 'idle' | 'connecting' | 'running'; error?: CleanupError };

/** A visit owns the event log and one on-demand, abortable model request. */
export const createCleanupDemo = ({ initialEvents = [] }: { initialEvents?: unknown[] } = {}) => {
  const history = initialEvents.map(readCleanupEvent);
  let sourceKeys: string[] = [];
  for (const event of history) {
    if (event.type === 'sessionCleared') sourceKeys = [];
    if (event.type === 'segmentCaptured') {
      const key = segmentKey(event.segment);
      if (sourceKeys.includes(key)) throw new Error('Cleanup history repeats a source segment.');
      sourceKeys.push(key);
    }
    if (
      event.type === 'cleanupAccepted' &&
      (event.segmentKeys.length !== sourceKeys.length ||
        event.segmentKeys.some((key, index) => key !== sourceKeys[index]))
    )
      throw new Error('Cleanup history refers to an unknown transcript.');
  }
  const kit = makeKatakit({
    existingEvents: history,
    plugins: [CleanupPlugin.configure({})],
  }).start();
  const { content$ } = kit.getObservables(CleanupPlugin);
  const { record } = kit.getMethods(CleanupPlugin);
  const request$ = new BehaviorSubject<Request>({ phase: 'idle' });
  const provisional$ = new BehaviorSubject('');
  const state$ = property(
    combineLatest([content$, request$, provisional$]).pipe(
      map(([content, request, provisional]) => ({
        ...content,
        transcript: content.segments.map(segment => segment.text).join(' '),
        stale:
          !!content.result &&
          content.result.segmentKeys.join('\0') !== content.segments.map(segmentKey).join('\0'),
        request,
        provisional,
      }))
    )
  );
  let closed = false;
  let active: AbortController | undefined;
  const cancel = (resetFailure = false) => {
    active?.abort();
    active = undefined;
    if (!closed)
      request$.next({
        phase: 'idle',
        error: resetFailure ? undefined : request$.value.error,
      });
  };
  return {
    state$,
    events$: kit.getObservables(EventLogPlugin).events$,
    ingestSegment: (segment: CleanupSegment) => {
      if (
        closed ||
        !isSegment(segment) ||
        content$.get().segments.some(existing => segmentKey(existing) === segmentKey(segment))
      )
        return;
      cancel();
      record({ type: 'segmentCaptured', segment: { ...segment, text: segment.text.trim() } });
    },
    updateProvisional: (text: string) => {
      if (closed) return;
      if (text.trim()) cancel();
      provisional$.next(text);
    },
    flush: () => {
      if (!closed) provisional$.next('');
    },
    clear: () => {
      if (closed) return;
      cancel();
      provisional$.next('');
      record({ type: 'sessionCleared' });
    },
    cancel,
    run: async (preset: CleanupPreset, custom: string, connect: CleanupConnect) => {
      if (closed || active || request$.value.error?.policy.terminal) return;
      const segments = content$.get().segments;
      if (!segments.length || provisional$.value.trim()) return;
      const controller = new AbortController();
      active = controller;
      const valid = () => !closed && active === controller && !controller.signal.aborted;
      let connection: Awaited<ReturnType<CleanupConnect>> | undefined;
      let sent = false;
      request$.next({ phase: 'connecting' });
      try {
        connection = await connect({ signal: controller.signal });
        if (!valid()) return;
        const { body, prompt } = createCleanupRequest(
          segments.map(segment => segment.text).join(' '),
          preset,
          custom,
          connection
        );
        request$.next({ phase: 'running' });
        sent = true;
        const response = await connection.requestCompletion({ body, signal: controller.signal });
        if (!valid()) return;
        record({
          type: 'cleanupAccepted',
          preset,
          prompt,
          text: readCleanup(response),
          segmentKeys: segments.map(segmentKey),
        });
        request$.next({ phase: 'idle' });
      } catch (error) {
        if (!valid()) return;
        const failure =
          error instanceof CleanupError
            ? error
            : new CleanupError('Cleanup failed. Check your model connection and try again.');
        if (sent) {
          try {
            connection?.reportFailure?.(failure);
          } catch {
            /* Diagnostics are best effort. */
          }
        }
        request$.next({ phase: 'idle', error: failure });
      } finally {
        if (active === controller) active = undefined;
      }
    },
    close: () => {
      if (closed) return;
      cancel();
      closed = true;
      kit.stop();
      request$.complete();
      provisional$.complete();
    },
  };
};
export type CleanupRuntime = ReturnType<typeof createCleanupDemo>;
