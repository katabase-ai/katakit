import { EventLogPlugin, makeKatakit, type KatakitEvent } from '@katakit/core';
import type { TranscriptionSegment } from '@katakit/transcript-ingestion';
import { TranscriptIngestionPlugin, finalizedWords } from './transcript';
import { WordRushPlugin } from './plugin';

/** Construct inert, typed in-memory history; live work requires an explicit begin/connect. */
export const makeWordRushRound = (existingEvents: KatakitEvent[] = []) =>
  makeKatakit({
    existingEvents,
    plugins: [TranscriptIngestionPlugin.configure({}), WordRushPlugin.configure({})],
  });

export const createWordRushRound = (existingEvents: KatakitEvent[] = []) => {
  const running = makeWordRushRound(existingEvents).start();
  const game = running.getMethods(WordRushPlugin);
  const transcript = running.getObservables(TranscriptIngestionPlugin);
  // Producer-side retransmission protection, scoped to this round's input adapter.
  const seen = new Set(transcript.collectedTranscriptionSegments$.get().map(segment => segment.id));
  return {
    game,
    completeTurn: running.getMethods(TranscriptIngestionPlugin).completeTurn,
    ingestTranscriptionSegment: (segment: TranscriptionSegment) => {
      if (seen.has(segment.id)) return;
      seen.add(segment.id);
      if (!game.ingestTranscriptionSegment(segment)) seen.delete(segment.id);
    },
    ...running.getObservables(WordRushPlugin),
    ...transcript,
    words$: finalizedWords(transcript.transcriptionSegments$),
    events$: running.getObservables(EventLogPlugin).events$,
    stop: running.stop,
  };
};
export type WordRushRound = ReturnType<typeof createWordRushRound>;
