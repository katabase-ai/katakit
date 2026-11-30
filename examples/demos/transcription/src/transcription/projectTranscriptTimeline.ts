import type { TranscriptIngestionEvent } from '@katakit/transcript-ingestion';

type Interval = {
  id: string;
  text: string;
  startMs: number;
  endMs: number;
  pending?: boolean;
};

export type TranscriptRecording = {
  id: string;
  sourceId: string;
  utterances: readonly Interval[];
  turns: readonly Interval[];
};

/** Derive audio intervals and their recording from log order; replay acquires no resources. */
export const projectTranscriptTimeline = (
  recordings: readonly TranscriptRecording[],
  event: TranscriptIngestionEvent
): readonly TranscriptRecording[] => {
  if (event.type === 'provisionalUtteranceAdded') return recordings;
  const last = recordings.at(-1);
  if (event.type === 'conversationTurnAdded') {
    const pending = last?.turns.at(-1);
    if (!last || !pending?.pending) return recordings;
    return [
      ...recordings.slice(0, -1),
      {
        ...last,
        turns: [
          ...last.turns.slice(0, -1),
          // Retain the first utterance's identity so an inspected pending turn stays selected.
          { id: pending.id, text: event.text, startMs: event.startMs, endMs: event.endMs },
        ],
      },
    ];
  }

  const interval: Interval = {
    id: event.id,
    text: event.text,
    startMs: event.startMs,
    endMs: event.endMs,
  };
  const previous = last?.utterances.at(-1);
  // Each source has its own audio clock. Also separate an explicitly backwards clock
  // after a flushed turn rather than placing the new recording over old intervals.
  const newRecording =
    !last ||
    last.sourceId !== event.speaker ||
    (!last.turns.at(-1)?.pending && previous !== undefined && event.endMs < previous.startMs);
  if (newRecording) {
    return [
      ...recordings,
      {
        id: event.id,
        sourceId: event.speaker,
        utterances: [interval],
        turns: [{ ...interval, pending: true }],
      },
    ];
  }
  const pending = last.turns.at(-1);
  const turns = pending?.pending
    ? [
        ...last.turns.slice(0, -1),
        { ...pending, text: `${pending.text} ${event.text}`, endMs: event.endMs },
      ]
    : [...last.turns, { ...interval, pending: true }];
  return [
    ...recordings.slice(0, -1),
    { ...last, utterances: [...last.utterances, interval], turns },
  ];
};
