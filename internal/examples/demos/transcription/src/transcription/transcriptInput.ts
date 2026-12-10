import { EventLogPlugin, makeKatakit, type WithEager } from '@katakit/core';
import {
  makeTranscriptIngestionPlugin,
  type TranscriptIngestionEvent,
} from '@katakit/transcript-ingestion';
import type { TranscriptionSegment } from '@katakit/transcription';
import type { Observable } from 'rxjs';

/** Own one visit's ingestion log and live timer, independently of capture and model selection. */
export const createTranscriptInput = (initialEvents: readonly TranscriptIngestionEvent[] = []) => {
  const turnSilenceMs = 1400;
  const transcript = makeTranscriptIngestionPlugin({ turnSilenceMs });
  const kit = makeKatakit({
    existingEvents: initialEvents.map(event => ({
      ...event,
      meta: { ...event.meta, timestamp: new Date(event.meta.timestamp) },
    })),
    plugins: [transcript.configure({})],
  }).start();
  const input = kit.getMethods(transcript);
  const views = kit.getObservables(transcript);
  // This runtime registers only ingestion, whose events are declared as KatakitEvent types.
  const events$ = kit.getObservables(EventLogPlugin).events$ as WithEager<
    Observable<TranscriptIngestionEvent>
  >;
  // Admission caches are reconstructed from the log, never a second transcript authority.
  const segments = views.collectedTranscriptionSegments$.get();
  const seen = new Set(segments.map(segment => segment.id));
  let closed = false;
  const flush = () => {
    if (closed) return;
    if (views.provisionalTranscriptionSegment$.get()?.text)
      input.updateProvisionalTranscriptionSegment({ speaker: 'input', text: '' });
  };
  return {
    views,
    events$,
    ingestSegment: (segment: TranscriptionSegment) => {
      if (closed) return;
      if (!segment.sourceId || !segment.id)
        throw new Error('Transcript input requires source and segment IDs.');
      const text = segment.text.trim();
      const id = JSON.stringify([segment.sourceId, segment.id]);
      if (!text || seen.has(id)) return;
      const startMs = segment.startMs ?? 0;
      const endMs = segment.endMs ?? startMs;
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 || endMs < startMs)
        throw new Error('Transcript audio timestamps must be finite, nonnegative, and ordered.');
      input.ingestTranscriptionSegment({
        id,
        speaker: segment.sourceId,
        text,
        startMs,
        endMs,
      });
      seen.add(id);
    },
    updateProvisional: (text: string, segment?: TranscriptionSegment) => {
      if (closed) return;
      const id = segment?.sourceId && segment.id && JSON.stringify([segment.sourceId, segment.id]);
      if (id && seen.has(id)) return;
      const startMs = segment?.startMs;
      const endMs = segment?.endMs;
      const timed =
        id &&
        startMs !== undefined &&
        endMs !== undefined &&
        Number.isFinite(startMs) &&
        Number.isFinite(endMs) &&
        startMs >= 0 &&
        endMs >= startMs;
      input.updateProvisionalTranscriptionSegment({
        text,
        speaker: segment?.sourceId || 'input',
        ...(timed ? { id, startMs, endMs } : {}),
      });
    },
    flush,
    close: () => {
      if (closed) return;
      closed = true;
      kit.stop();
    },
  };
};
