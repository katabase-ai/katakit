import { EventLogPlugin, makeKatakit, property, type WithEager } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import type { TranscriptionSegment } from '../audio/transcriber';
import { combineLatest, map, shareReplay, Subject, takeUntil, type Observable } from 'rxjs';
import { makeTopicPlugin } from './plugin';
import type { TopicDemoEvent } from './events';

/** One conversation, one log. Restoration acquires no input and makes no model connection. */
export const createTopicDemo = ({
  initialEvents = [],
}: { initialEvents?: readonly TopicDemoEvent[] } = {}) => {
  const transcript = makeTranscriptIngestionPlugin();
  const topicPlugin = makeTopicPlugin(transcript);
  const kit = makeKatakit({
    existingEvents: initialEvents.map(event => ({
      ...event,
      meta: { ...event.meta, timestamp: new Date(event.meta.timestamp) },
    })),
    plugins: [transcript.configure({}), topicPlugin.configure({})],
  });
  const views = kit.getObservables(transcript);
  const topicState$ = kit.getObservables(topicPlugin).state$;
  const closed$ = new Subject<void>();
  const state$ = property(
    combineLatest([
      topicState$,
      views.collectedConversationTurns$,
      views.pendingConversationTurn$,
      views.provisionalTranscriptionSegment$,
    ]).pipe(
      map(([topic, completed, current, provisional]) => ({
        topic,
        completed,
        current: current ?? undefined,
        provisional: provisional?.text,
      })),
      takeUntil(closed$),
      shareReplay({ bufferSize: 1, refCount: true })
    )
  );
  const running = kit.start();
  const input = running.getMethods(transcript);
  const topic = running.getMethods(topicPlugin);
  // This log contains only these two plugins' typed events.
  const events$ = kit.getObservables(EventLogPlugin).events$ as WithEager<
    Observable<TopicDemoEvent>
  >;
  const seen = new Set(views.collectedTranscriptionSegments$.get().map(segment => segment.id));
  let closed = false;
  const flush = () => {
    if (closed) return;
    input.completeTurn();
    if (views.provisionalTranscriptionSegment$.get()?.text)
      input.updateProvisionalTranscriptionSegment({ speaker: 'input', text: '' });
  };
  return {
    topic,
    state$,
    events$,
    ingestSegment: (segment: TranscriptionSegment) => {
      if (closed) return;
      if (!segment.sourceId || !segment.id)
        throw new Error('Transcript input requires source and segment IDs.');
      const text = segment.text.trim();
      const id = JSON.stringify([segment.sourceId, segment.id]);
      if (!text || seen.has(id)) return;
      const startMs = segment.startMs ?? 0,
        endMs = segment.endMs ?? startMs;
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 || endMs < startMs)
        throw new Error('Transcript audio timestamps must be finite, nonnegative, and ordered.');
      const previous = views.collectedTranscriptionSegments$.get().at(-1);
      const pending = views.pendingConversationTurn$.get();
      if (
        (pending && endMs < pending.startMs) ||
        (previous &&
          (previous.speaker !== segment.sourceId ||
            (segment.startMs !== undefined && segment.startMs - previous.endMs > 1400)))
      )
        flush();
      input.ingestTranscriptionSegment({ id, speaker: segment.sourceId, text, startMs, endMs });
      seen.add(id);
    },
    updateProvisional: (text: string) => {
      if (!closed) input.updateProvisionalTranscriptionSegment({ text, speaker: 'input' });
    },
    /** A single recognizer owns all turns when attached to a single-source host. */
    completeTurn: () => {
      if (!closed) input.completeTurn();
    },
    /** A stale boundary from another recognizer must not split this source's pending turn. */
    completeTurnForSource: (sourceId: string) => {
      if (
        !closed &&
        views.pendingConversationTurn$.get() &&
        views.collectedTranscriptionSegments$.get().at(-1)?.speaker === sourceId
      )
        input.completeTurn();
    },
    flush,
    close: () => {
      if (closed) return;
      closed = true;
      topic.close();
      closed$.next();
      closed$.complete();
      running.stop();
    },
  };
};
