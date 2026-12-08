import { EventLogPlugin, makeKatakit, type KatakitEvent } from '@katakit/core';
import type { Utterance } from '@katakit/transcript-ingestion';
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
  const seen = new Set(transcript.collectedUtterances$.get().map(utterance => utterance.id));
  return {
    game,
    ingestUtterance: (utterance: Utterance) => {
      if (seen.has(utterance.id)) return;
      seen.add(utterance.id);
      if (!game.ingestUtterance(utterance)) seen.delete(utterance.id);
    },
    ...running.getObservables(WordRushPlugin),
    ...transcript,
    words$: finalizedWords(transcript.utterances$),
    events$: running.getObservables(EventLogPlugin).events$,
    stop: running.stop,
  };
};
export type WordRushRound = ReturnType<typeof createWordRushRound>;
