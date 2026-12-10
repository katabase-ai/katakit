import { EventLogPlugin, evolve, makeKatakitPlugin, property, START } from '@katakit/core';
import { distinctUntilChanged, filter, map, scan, startWith } from 'rxjs';
import {
  ConversationTurn,
  ConversationTurnAddedEvent,
  PendingConversationTurn,
  ProvisionalTranscriptionSegment,
  ProvisionalTranscriptionSegmentAddedEvent,
  TranscriptionSegment,
  TranscriptionSegmentAddedEvent,
} from './events';

export const makeTranscriptIngestionPlugin = ({
  turnSilenceMs = 1400,
}: {
  turnSilenceMs?: number;
} = {}) => {
  if (!Number.isFinite(turnSilenceMs) || turnSilenceMs < 0) {
    throw new Error('turnSilenceMs must be a nonnegative number');
  }

  return makeKatakitPlugin({
    type: 'TranscriptIngestion',
    configure: (_options: {}) => ({}),
    observables: ({ getObservables }) => {
      const { events$ } = getObservables(EventLogPlugin);

      const transcriptionSegments$ = events$.pipe(
        filter(
          (event): event is TranscriptionSegmentAddedEvent =>
            event.type === 'transcriptionSegmentAdded'
        ),
        map(({ meta: _meta, type: _type, ...segment }) => segment)
      );
      const collectedTranscriptionSegments$ = property(
        transcriptionSegments$.pipe(
          scan((segments, segment) => [...segments, segment], [] as TranscriptionSegment[]),
          startWith([] as TranscriptionSegment[])
        )
      );

      const conversationTurns$ = events$.pipe(
        filter(
          (event): event is ConversationTurnAddedEvent => event.type === 'conversationTurnAdded'
        ),
        map(({ meta: _meta, type: _type, ...conversationTurn }) => conversationTurn)
      );
      const collectedConversationTurns$ = property(
        conversationTurns$.pipe(
          scan((turns, turn) => [...turns, turn], [] as ConversationTurn[]),
          startWith([] as ConversationTurn[])
        )
      );

      const provisionalTranscriptionSegments$ = events$.pipe(
        filter(
          (event): event is ProvisionalTranscriptionSegmentAddedEvent =>
            event.type === 'provisionalTranscriptionSegmentAdded'
        ),
        map(
          ({ meta: _meta, type: _type, ...provisionalTranscriptionSegment }) =>
            provisionalTranscriptionSegment satisfies ProvisionalTranscriptionSegment
        )
      );

      const provisionalTranscriptionSegment$ = property(
        events$.pipe(
          filter(
            (
              event
            ): event is
              | ProvisionalTranscriptionSegmentAddedEvent
              | TranscriptionSegmentAddedEvent =>
              event.type === 'provisionalTranscriptionSegmentAdded' ||
              event.type === 'transcriptionSegmentAdded'
          ),
          evolve(
            (current, event) => {
              if (event.type === 'provisionalTranscriptionSegmentAdded') {
                const { meta: _meta, type: _type, ...provisional } = event;
                return provisional;
              }
              // A late final for another segment must not erase the newer draft.
              if (current?.id && (current.id !== event.id || current.speaker !== event.speaker))
                return current;
              return null;
            },
            null as ProvisionalTranscriptionSegment | null
          ),
          startWith(null as ProvisionalTranscriptionSegment | null),
          distinctUntilChanged()
        )
      );

      const pendingConversationTurn$ = property(
        events$.pipe(
          filter(
            (event): event is TranscriptionSegmentAddedEvent | ConversationTurnAddedEvent =>
              event.type === 'transcriptionSegmentAdded' || event.type === 'conversationTurnAdded'
          ),
          evolve((acc, event) => {
            if (event.type === 'conversationTurnAdded') {
              return [];
            }
            const { type: _type, meta: _meta, ...segment } = event;
            return [...acc, segment];
          }, [] as TranscriptionSegment[]),
          evolve(
            (acc, segments) => {
              if (segments.length === 0) {
                return null;
              }
              const last = segments[segments.length - 1]!;
              if (acc) {
                return {
                  ...acc,
                  endMs: Math.max(acc.endMs, last.endMs),
                  text: acc.text + ' ' + last.text,
                } satisfies PendingConversationTurn;
              } else if (segments.length === 1) {
                return {
                  text: last.text,
                  startMs: last.startMs,
                  endMs: last.endMs,
                } satisfies PendingConversationTurn;
              } else {
                throw new Error(
                  'Unexpected state: multiple segments without existing accumulators'
                );
              }
            },
            null as null | PendingConversationTurn
          ),
          startWith(null)
        )
      );

      return {
        transcriptionSegments$,
        collectedTranscriptionSegments$,
        conversationTurns$,
        collectedConversationTurns$,
        provisionalTranscriptionSegments$,
        provisionalTranscriptionSegment$,
        pendingConversationTurn$,
      };
    },
    methods: ({ observables: { pendingConversationTurn$ }, getMethods }) => {
      const { emitEvent } = getMethods(EventLogPlugin);

      let timer: ReturnType<typeof setTimeout> | null = null;

      const cancelTimer = () => {
        if (timer) clearTimeout(timer);
        timer = null;
      };
      /** Complete the pending turn on delivery silence or runtime shutdown.
       * A later recognition draft remains until replaced, cleared explicitly, or finalized. */
      const flush = () => {
        cancelTimer();
        const pendingTurn = pendingConversationTurn$.get();
        if (pendingTurn) {
          emitEvent({
            type: 'conversationTurnAdded',
            id: crypto.randomUUID(),
            ...pendingTurn,
          } satisfies Omit<ConversationTurnAddedEvent, 'meta'>);
        }
      };

      return {
        updateProvisionalTranscriptionSegment: (
          provisionalTranscriptionSegment: ProvisionalTranscriptionSegment
        ) => {
          emitEvent({
            type: 'provisionalTranscriptionSegmentAdded',
            ...provisionalTranscriptionSegment,
          } satisfies Omit<ProvisionalTranscriptionSegmentAddedEvent, 'meta'>);
        },
        ingestTranscriptionSegment: (segment: TranscriptionSegment) => {
          emitEvent({
            type: 'transcriptionSegmentAdded',
            ...segment,
          });

          cancelTimer();
          timer = setTimeout(flush, turnSilenceMs);
        },
        [START]: () => () => {
          flush();
          cancelTimer();
        },
      };
    },
  });
};
