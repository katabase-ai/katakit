import * as v from 'valibot';
import { NoteSchema } from './notesModel';

const cursor = v.pipe(v.number(), v.integer(), v.minValue(0));

/** Accepted outlines include their IDs and cursor, so replay needs neither a model nor new IDs. */
export const NotesEventSchema = v.variant('type', [
  v.strictObject({
    type: v.literal('transcriptTurn'),
    turn: v.object({
      id: v.string(),
      sourceId: v.optional(v.string()),
      text: v.string(),
      speaker: v.optional(v.string()),
      startMs: v.optional(v.number()),
      endMs: v.optional(v.number()),
    }),
  }),
  v.strictObject({ type: v.literal('notesUpdated'), notes: v.array(NoteSchema), cursor }),
  v.strictObject({ type: v.literal('notesCleared'), cursor }),
]);

export type NotesEvent = v.InferOutput<typeof NotesEventSchema>;
/** The finalized text snapshot used as evidence for an accepted outline. */
export type NotesTurn = Extract<NotesEvent, { type: 'transcriptTurn' }>['turn'];

export const readNotesEvent = (record: unknown, index: number) => {
  // Payload-only histories predate core metadata. Preserve order; epoch denotes unknown time.
  if (typeof record === 'object' && record !== null && !('meta' in record))
    return { ...v.parse(NotesEventSchema, record), meta: { seq: index, timestamp: new Date(0) } };
  const { meta, ...payload } = v.parse(
    v.looseObject({
      meta: v.object({
        seq: v.pipe(v.number(), v.integer(), v.minValue(0)),
        timestamp: v.pipe(v.union([v.date(), v.pipe(v.string(), v.isoTimestamp())]), v.toDate()),
      }),
    }),
    record
  );
  return { ...v.parse(NotesEventSchema, payload), meta };
};
