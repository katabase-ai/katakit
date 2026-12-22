import type { KatakitEvent } from '@katakit/core';
import type { TranscriptIngestionEvent } from '@katakit/transcript-ingestion';
import * as v from 'valibot';
import { NoteSchema, type Note } from './notesModel';

/** One accepted decision records its outline and processing cursor atomically. */
export type NotesDecision =
  | { type: 'notesUpdated'; notes: Note[]; cursor: number }
  | { type: 'notesCleared'; cursor: number };
export type NotesEvent = KatakitEvent<NotesDecision>;

const cursor = v.pipe(v.number(), v.integer(), v.minValue(0));
const text = { text: v.string() };
const turn = { id: v.string(), ...text, startMs: v.number(), endMs: v.number() };
// Validation belongs at the imported-history boundary, not in live projections.
const HistoryPayload = v.variant('type', [
  v.strictObject({ type: v.literal('notesUpdated'), notes: v.array(NoteSchema), cursor }),
  v.strictObject({ type: v.literal('notesCleared'), cursor }),
  v.strictObject({ type: v.literal('transcriptionSegmentAdded'), ...turn, speaker: v.string() }),
  v.strictObject({ type: v.literal('utteranceAdded'), ...turn, speaker: v.string() }),
  v.strictObject({ type: v.literal('conversationTurnAdded'), ...turn }),
  v.strictObject({
    type: v.literal('provisionalTranscriptionSegmentAdded'),
    ...text,
    speaker: v.string(),
  }),
  v.strictObject({ type: v.literal('provisionalUtteranceAdded'), ...text, speaker: v.string() }),
  v.strictObject({
    type: v.literal('transcriptTurn'),
    turn: v.object({
      id: v.string(),
      sourceId: v.string(),
      ...text,
      speaker: v.optional(v.string()),
      startMs: v.optional(v.number()),
      endMs: v.optional(v.number()),
    }),
  }),
]);

/** Read full visit histories, including the older completed-turn-only format. */
export const readNotesEvent = (
  record: unknown,
  index: number
): NotesEvent | TranscriptIngestionEvent => {
  const { meta, ...payload } = v.parse(
    v.looseObject({
      meta: v.optional(
        v.object({
          seq: cursor,
          timestamp: v.pipe(v.union([v.date(), v.pipe(v.string(), v.isoTimestamp())]), v.toDate()),
        }),
        { seq: index, timestamp: new Date(0) }
      ),
    }),
    record
  );
  const event = v.parse(HistoryPayload, payload);
  if (event.type === 'transcriptTurn') {
    return {
      type: 'conversationTurnAdded',
      meta,
      id: event.turn.id,
      text: event.turn.text,
      startMs: event.turn.startMs ?? -1,
      endMs: event.turn.endMs ?? -1,
    };
  }
  if (event.type === 'utteranceAdded') {
    return { ...event, type: 'transcriptionSegmentAdded', meta };
  }
  if (event.type === 'provisionalUtteranceAdded') {
    return { ...event, type: 'provisionalTranscriptionSegmentAdded', meta };
  }
  return { ...event, meta };
};
