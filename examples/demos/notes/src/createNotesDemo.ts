import { EventLogPlugin, makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { readNotesEvent } from './notesEvents';
import { createTranscriptInput } from './transcriptInput';
import { makeNotesPlugin } from './notesPlugin';

/** Replaying a visit restores content; only explicit admission starts new model work. */
export const createNotesDemo = ({ initialEvents = [] }: { initialEvents?: unknown[] } = {}) => {
  const transcript = makeTranscriptIngestionPlugin();
  const notesPlugin = makeNotesPlugin();
  const kit = makeKatakit({
    existingEvents: initialEvents.map(readNotesEvent),
    plugins: [transcript.configure({}), notesPlugin.configure({ transcript })],
  }).start();
  const input = createTranscriptInput(kit.getMethods(transcript), kit.getObservables(transcript));
  let stopped = false;
  return {
    ingestSegment: input.ingestSegment,
    completeTurn: input.completeTurn,
    updateProvisional: input.updateProvisional,
    flush: input.flush,
    notes: kit.getMethods(notesPlugin),
    ...kit.getObservables(notesPlugin),
    transcript: input.views,
    events$: kit.getObservables(EventLogPlugin).events$,
    close: () => {
      if (stopped) return;
      stopped = true;
      input.close();
      // Reverse cleanup aborts Notes first, then records ingestion's final pending turn.
      kit.stop();
    },
  };
};
