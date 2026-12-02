import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import type { TranscriptionSegment } from '@katakit/transcription';

// Keep recognition separate from Katakit: finalized segments become turns here.
export const createTranscriptSession = () => {
  const Transcript = makeTranscriptIngestionPlugin();
  const kit = makeKatakit({ plugins: [Transcript.configure({})] }).start();
  const methods = kit.getMethods(Transcript);
  const { collectedConversationTurns$, pendingConversationTurn$, provisionalUtterance$ } =
    kit.getObservables(Transcript);
  const seen = new Set<string>();
  return {
    turns$: collectedConversationTurns$,
    pending$: pendingConversationTurn$,
    provisional$: provisionalUtterance$,
    onProvisional: (text: string) =>
      methods.updateProvisionalUtterance({ speaker: 'microphone', text: text.trim() }),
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
    onStop: () => {
      if (provisionalUtterance$.get()?.text)
        methods.updateProvisionalUtterance({ speaker: 'microphone', text: '' });
    },
    close: kit.stop,
  };
};
