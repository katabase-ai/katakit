import {
  createTranscriptSession,
  type TranscriptIngestionEvent,
} from '@katakit/transcript-ingestion';

/** This demo explicitly treats its input as one speaker and selects both grouping rules. */
export const createTranscriptInput = (initialEvents: readonly TranscriptIngestionEvent[] = []) =>
  createTranscriptSession({
    initialEvents,
    assembly: { wordGapMs: 500, turnDeliveryGapMs: 1400 },
  });
