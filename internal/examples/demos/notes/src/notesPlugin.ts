import { EventLogPlugin, makeEffect, makeKatakitPlugin, property, START } from '@katakit/core';
import type { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { delay } from 'es-toolkit';
import {
  combineLatest,
  distinctUntilChanged,
  map,
  merge,
  filter,
  shareReplay,
  startWith,
  Subject,
  takeUntil,
} from 'rxjs';
import { applyNotesResult } from './applyNotesResult';
import type { NotesDecision, NotesEvent } from './notesEvents';
import {
  createNotesRequest,
  NotesRequestError,
  parseNotesCompletion,
  type Note,
  type NotesConnection,
} from './notesModel';

/** A failed request is tried again on its own this many times before notes pause. */
const DEFAULT_RETRY_LIMIT = 2;
const DEFAULT_RETRY_AFTER_MS = 300;

type RequestState =
  | { status: 'idle' | 'requesting'; failure?: never }
  | { status: 'waiting' | 'paused'; failure: NotesRequestError };

/** The log owns content. Connections, cancellation and retry state belong to this live visit. */
export const makeNotesPlugin = () =>
  makeKatakitPlugin({
    type: 'Notes',
    configure: (options: { transcript: ReturnType<typeof makeTranscriptIngestionPlugin> }) => ({
      ...options,
      request: new Subject<RequestState>(),
      retry: new Subject<void>(),
      closed: new Subject<void>(),
    }),
    observables: ({ options, getObservables }) => {
      const decisions$ = getObservables(EventLogPlugin).events$.pipe(
        filter(
          (event): event is NotesEvent =>
            event.type === 'notesUpdated' || event.type === 'notesCleared'
        )
      );
      const outline$ = property(
        decisions$.pipe(
          map(event => (event.type === 'notesUpdated' ? event.notes : [])),
          startWith([] as Note[]),
          shareReplay({ bufferSize: 1, refCount: true })
        )
      );
      const cursor$ = property(
        decisions$.pipe(
          map(event => event.cursor),
          startWith(0),
          distinctUntilChanged(),
          shareReplay({ bufferSize: 1, refCount: true })
        )
      );
      const { collectedConversationTurns$: turns$ } = getObservables(options.transcript);
      const pendingTurns$ = property(
        combineLatest([turns$, cursor$]).pipe(
          map(([turns, cursor]) => turns.slice(cursor)),
          shareReplay({ bufferSize: 1, refCount: true })
        )
      );
      const request$ = property(
        options.request.pipe(
          startWith<RequestState>({ status: 'idle' }),
          shareReplay({ bufferSize: 1, refCount: true })
        )
      );
      const markdown$ = property(
        outline$.pipe(
          map(notes =>
            notes
              .flatMap(note => [
                `- ${note.text.replaceAll('\n', '\n  ')}`,
                ...note.children.map(child => `  - ${child.text.replaceAll('\n', '\n    ')}`),
              ])
              .join('\n')
          ),
          distinctUntilChanged(),
          shareReplay({ bufferSize: 1, refCount: true })
        )
      );
      return { outline$, cursor$, pendingTurns$, request$, markdown$ };
    },
    methods: ({ options, observables, getMethods, getObservables }) => {
      const { outline$, cursor$, pendingTurns$, request$ } = observables;
      const { collectedConversationTurns$: turns$ } = getObservables(options.transcript);
      const log = getMethods(EventLogPlugin);
      const emitEvent = (event: NotesDecision) => log.emitEvent(event);
      let connection: NotesConnection | undefined;
      let controller: AbortController | undefined;
      let closed = false;
      const cancel = () => {
        controller?.abort();
        controller = undefined;
      };

      /** Execute and validate one prepared batch without committing its result. */
      const executeRequest = async (
        activeConnection: NotesConnection,
        request: ReturnType<typeof createNotesRequest>,
        notes: Note[],
        signal: AbortSignal
      ) => {
        const completion = await activeConnection.requestCompletion({ body: request.body, signal });
        signal.throwIfAborted();
        return {
          type: 'notesUpdated',
          notes: applyNotesResult({ notes, response: parseNotesCompletion(completion) }),
          cursor: request.end,
        } satisfies NotesDecision;
      };

      /** Each accepted batch gets its own retry budget; retries rebuild from current projections. */
      const requestWithRetry = async (activeConnection: NotesConnection, signal: AbortSignal) => {
        for (let retries = 0; !signal.aborted; retries++) {
          let requestStarted = false;
          try {
            options.request.next({ status: 'requesting' });
            const notes = outline$.get();
            const request = createNotesRequest({
              notes,
              turns: turns$.get(),
              cursor: cursor$.get(),
              connection: activeConnection,
            });
            requestStarted = true;
            return await executeRequest(activeConnection, request, notes, signal);
          } catch (error) {
            if (signal.aborted) return;
            const failure =
              error instanceof NotesRequestError
                ? error
                : new NotesRequestError('Notes could not be updated.');
            // Local sizing failures have no transport request to correlate.
            if (requestStarted) activeConnection.reportFailure?.(failure);
            const {
              retryAfterMs = DEFAULT_RETRY_AFTER_MS,
              retryLimit = DEFAULT_RETRY_LIMIT,
              terminal,
              restart,
            } = failure.policy;
            if (terminal || restart || retries >= retryLimit) {
              options.request.next({ status: 'paused', failure });
              return;
            }
            options.request.next({ status: 'waiting', failure });
            try {
              await delay(retryAfterMs, { signal });
            } catch {
              // Clear, close, pause, or connection replacement cancels the retry delay.
              return;
            }
          }
        }
      };

      return {
        connect: (next: NotesConnection) => {
          if (closed) return;
          cancel();
          connection = next;
          options.request.next({ status: 'idle' });
          options.retry.next();
        },
        pause: () => {
          if (closed) return;
          cancel();
          connection = undefined;
          options.request.next({ status: 'idle' });
        },
        retry: () => {
          if (closed || controller || request$.get().failure?.policy.terminal) return;
          options.request.next({ status: 'idle' });
          options.retry.next();
        },
        clear: () => {
          if (closed) return;
          cancel();
          const failure = request$.get().failure;
          const keepPaused = failure?.policy.terminal && !failure.policy.clearable;
          emitEvent({ type: 'notesCleared', cursor: turns$.get().length });
          options.request.next(keepPaused ? { status: 'paused', failure } : { status: 'idle' });
        },
        [START]: () => () => {
          closed = true;
          cancel();
          options.closed.next();
          options.closed.complete();
          options.retry.complete();
          options.request.complete();
        },
        process: async () => {
          if (closed || controller || !connection || request$.get().status === 'paused') return;
          const activeConnection = connection;
          const abort = new AbortController();
          controller = abort;
          try {
            while (!abort.signal.aborted && pendingTurns$.get().length > 0) {
              const decision = await requestWithRetry(activeConnection, abort.signal);
              // Cancellation can occur between validation and this continuation.
              if (!decision || closed || abort.signal.aborted) return;
              emitEvent(decision);
              options.request.next({ status: 'idle' });
            }
          } finally {
            if (controller === abort) controller = undefined;
          }
        },
      };
    },
    effects: ({ options, methods, observables }) => [
      makeEffect({
        on: merge(observables.pendingTurns$, options.retry).pipe(takeUntil(options.closed)),
        backpressure: 'latest',
        // The controller owns single flight. An obsolete transport need not settle before recovery.
        handler: () => {
          void methods.process();
        },
      }),
    ],
  });
