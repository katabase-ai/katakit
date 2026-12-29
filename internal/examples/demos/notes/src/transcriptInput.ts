import type { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { map } from 'rxjs';

type SourceSegment = {
  id: string;
  sourceId: string;
  text: string;
  speaker?: string;
  startMs?: number;
  endMs?: number;
};
// Ingestion takes numeric audio offsets. Keep missing offsets distinct from a genuine 00:00.
const sourceTimes = (turn: { startMs: number; endMs: number }) => ({
  startMs: turn.startMs < 0 ? undefined : turn.startMs,
  endMs: turn.endMs < 0 ? undefined : turn.endMs,
});

type Transcript = ReturnType<ReturnType<typeof makeTranscriptIngestionPlugin>['configure']>;

/** Adapt source-scoped IDs and missing audio times at the producer boundary. */
export const createTranscriptInput = (
  input: ReturnType<Transcript['methods']>,
  views: ReturnType<Transcript['observables']>
) => {
  const seen = new Set(views.collectedTranscriptionSegments$.get().map(segment => segment.id));
  let closed = false;
  const flush = () => {
    if (closed) return;
    if (views.provisionalTranscriptionSegment$.get()?.text)
      input.updateProvisionalTranscriptionSegment({ speaker: 'input', text: '' });
  };
  return {
    views: {
      conversationTurns$: views.collectedConversationTurns$.pipe(
        map(turns => turns.map(turn => ({ ...turn, ...sourceTimes(turn) })))
      ),
      currentTurn$: views.pendingConversationTurn$.pipe(
        map(turn => (turn ? { ...turn, ...sourceTimes(turn) } : undefined))
      ),
      provisional$: views.provisionalTranscriptionSegment$.pipe(
        map(value => value?.text || undefined)
      ),
    },
    ingestSegment: (segment: SourceSegment) => {
      const text = segment.text.trim();
      const id = JSON.stringify([segment.sourceId, segment.id]);
      if (closed || !text || seen.has(id)) return;
      seen.add(id);
      input.ingestTranscriptionSegment({
        id,
        speaker: segment.speaker ?? segment.sourceId,
        text,
        startMs: segment.startMs ?? -1,
        endMs: segment.endMs ?? -1,
      });
    },
    completeTurn: () => {
      if (!closed) input.completeTurn();
    },
    updateProvisional: (text: string) => {
      if (!closed)
        input.updateProvisionalTranscriptionSegment({ text: text.trim(), speaker: 'input' });
    },
    flush,
    close: () => {
      if (closed) return;
      closed = true;
    },
  };
};
