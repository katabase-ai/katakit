import { EventLogPlugin, makeEffect, makeKatakitPlugin, property, skipReplay } from '@katakit/core';
import type { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import {
  combineLatest,
  filter,
  map,
  merge,
  scan,
  shareReplay,
  startWith,
  Subject,
  takeUntil,
} from 'rxjs';
import { delay } from 'es-toolkit';
import * as v from 'valibot';
import { isTopicEvent, type TopicEvent } from './events';
import {
  createTopicRequest,
  parseTopicCompletion,
  titleSchema,
  TopicRequestError,
  untilAborted,
  type TopicConnection,
} from './model';

type Content = {
  title: string | null;
  titleSequence: number | null;
  origin: 'model' | 'manual' | null;
  confirmed: boolean;
  cursor: number;
};
type RequestState =
  | { status: 'idle' | 'requesting'; failure?: never }
  | { status: 'waiting' | 'paused'; failure: TopicRequestError };
type Payload<Event> = Event extends TopicEvent ? Omit<Event, 'meta'> : never;

/** The event log owns titles and confirmation. This instance owns only live model work. */
export const makeTopicPlugin = (transcript: ReturnType<typeof makeTranscriptIngestionPlugin>) =>
  makeKatakitPlugin({
    type: 'TopicDetection',
    configure: (_options: {}) => ({
      request: new Subject<RequestState>(),
      kick: new Subject<void>(),
      closed: new Subject<void>(),
    }),
    observables: ({ options, getObservables }) => {
      const initial: Content = {
        title: null,
        titleSequence: null,
        origin: null,
        confirmed: false,
        cursor: 0,
      };
      const content$ = property(
        getObservables(EventLogPlugin).events$.pipe(
          filter(isTopicEvent),
          scan((content: Content, event): Content => {
            switch (event.type) {
              case 'topicAssessed':
                return {
                  ...content,
                  cursor: event.cursor,
                  ...(event.topic === null
                    ? {}
                    : {
                        title: event.topic,
                        titleSequence: event.meta.seq,
                        origin: 'model' as const,
                      }),
                };
              case 'topicConfirmed':
                return { ...content, confirmed: true };
              case 'topicEditedAndConfirmed':
                return {
                  ...content,
                  title: event.topic,
                  titleSequence: event.meta.seq,
                  origin: 'manual',
                  confirmed: true,
                };
              // Resume deliberately reassesses the whole conversation, even without new speech.
              case 'topicUpdatesResumed':
                return { ...content, confirmed: false, cursor: 0 };
            }
          }, initial),
          startWith(initial),
          takeUntil(options.closed),
          shareReplay({ bufferSize: 1, refCount: true })
        )
      );
      const state$ = property(
        combineLatest([
          content$,
          options.request.pipe(startWith<RequestState>({ status: 'idle' })),
        ]).pipe(
          map(([content, request]) => ({ ...content, ...request })),
          takeUntil(options.closed),
          shareReplay({ bufferSize: 1, refCount: true })
        )
      );
      return { content$, state$ };
    },
    methods: ({ options, observables, getMethods, getObservables }) => {
      const { content$, state$ } = observables;
      const turns$ = getObservables(transcript).collectedConversationTurns$;
      const log = getMethods(EventLogPlugin);
      const emit = (event: Payload<TopicEvent>) => log.emitEvent(event);
      let connection: TopicConnection | undefined;
      let controller: AbortController | undefined;
      let closed = false;
      const invalidate = () => {
        controller?.abort();
        if (state$.get().status !== 'paused') options.request.next({ status: 'idle' });
      };
      return {
        connect: (next: TopicConnection) => {
          if (closed) return;
          invalidate();
          connection = next;
          options.request.next({ status: 'idle' });
          options.kick.next();
        },
        pause: () => {
          if (!closed) {
            invalidate();
            connection = undefined;
          }
        },
        retry: () => {
          if (closed || state$.get().failure?.policy.terminal) return;
          options.request.next({ status: 'idle' });
          options.kick.next();
        },
        confirm: (titleSequence: number) => {
          const content = content$.get();
          if (
            closed ||
            content.confirmed ||
            !content.title ||
            content.titleSequence !== titleSequence
          )
            return false;
          invalidate();
          emit({ type: 'topicConfirmed', titleSequence });
          return true;
        },
        editAndConfirm: (text: string, basedOn: number | null) => {
          if (closed) return;
          const topic = v.parse(titleSchema, text);
          invalidate();
          emit({ type: 'topicEditedAndConfirmed', topic, basedOn });
        },
        resume: () => {
          if (closed || !content$.get().confirmed) return;
          emit({ type: 'topicUpdatesResumed' });
          options.kick.next();
        },
        close: () => {
          if (closed) return;
          closed = true;
          controller?.abort();
          connection = undefined;
          options.closed.next();
          options.closed.complete();
          options.kick.complete();
          options.request.complete();
        },
        process: async () => {
          if (closed || !connection || content$.get().confirmed || state$.get().status === 'paused')
            return;
          const activeConnection = connection;
          const abort = new AbortController();
          controller = abort;
          let retries = 0;
          while (
            !abort.signal.aborted &&
            !content$.get().confirmed &&
            turns$.get().length > content$.get().cursor
          ) {
            let sent = false;
            try {
              options.request.next({ status: 'requesting' });
              const turns = turns$.get();
              const body = createTopicRequest(turns, activeConnection);
              sent = true;
              const completion = await untilAborted(
                activeConnection.requestCompletion({ body, signal: abort.signal }),
                abort.signal
              );
              if (closed || abort.signal.aborted) return;
              const topic = parseTopicCompletion(completion);
              emit({ type: 'topicAssessed', topic, cursor: turns.length });
              retries = 0;
              options.request.next({ status: 'idle' });
            } catch (error) {
              if (closed || abort.signal.aborted) return;
              const failure =
                error instanceof TopicRequestError
                  ? error
                  : new TopicRequestError('The topic could not be updated.');
              if (sent) activeConnection.reportFailure?.(failure);
              const { retryLimit = 2, retryAfterMs = 300, terminal, restart } = failure.policy;
              if (terminal || restart || retries >= retryLimit) {
                options.request.next({ status: 'paused', failure });
                return;
              }
              retries++;
              options.request.next({ status: 'waiting', failure });
              try {
                await delay(retryAfterMs, { signal: abort.signal });
              } catch {
                return;
              }
            }
          }
        },
      };
    },
    effects: ({ options, methods, getObservables }) => [
      makeEffect({
        on: merge(
          getObservables(EventLogPlugin).events$.pipe(
            skipReplay(),
            filter(event => event.type === 'conversationTurnAdded')
          ),
          options.kick
        ).pipe(takeUntil(options.closed)),
        // Connection/resume triggers must survive cancellation of the active handler.
        // Each handler reads the current cursor, so queued triggers already covered are no-ops.
        backpressure: 'queue',
        handler: methods.process,
      }),
    ],
  });
