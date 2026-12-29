import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import type { TranscriptionSegment } from '@katakit/transcription';

// Keep recognition separate from Katakit: finalized segments become turns here.
export const createTranscriptSession = () => {
  const Transcript = makeTranscriptIngestionPlugin();
  const kit = makeKatakit({ plugins: [Transcript.configure({})] }).start();
  const methods = kit.getMethods(Transcript);
  const { collectedConversationTurns$, pendingConversationTurn$ } = kit.getObservables(Transcript);
  const seen = new Set<string>();
  return {
    turns$: collectedConversationTurns$,
    pending$: pendingConversationTurn$,
    onFinal: (segment: TranscriptionSegment) => {
      const id = JSON.stringify([segment.sourceId, segment.id]);
      const text = segment.text.trim();
      if (!text || seen.has(id)) return;
      seen.add(id);
      methods.ingestUtterance({
        id,
        speaker: segment.sourceId,
        text,
        startMs: segment.startMs ?? 0,
        endMs: segment.endMs ?? segment.startMs ?? 0,
      });
    },
    close: kit.stop,
  };
};
