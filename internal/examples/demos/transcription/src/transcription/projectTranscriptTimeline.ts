import type { TranscriptIngestionEvent } from '@katakit/transcript-ingestion';

type Interval = {
  id: string;
  text: string;
  startMs: number;
  endMs: number;
  pending?: boolean;
  provisional?: boolean;
};

export type TranscriptRecording = {
  id: string;
  sourceId: string;
  utterances: readonly Interval[];
  turns: readonly Interval[];
  provisional?: Interval;
};

/** Derive audio intervals and their recording from log order; replay acquires no resources. */
export const projectTranscriptTimeline = (
  recordings: readonly TranscriptRecording[],
  event: TranscriptIngestionEvent
): readonly TranscriptRecording[] => {
  if (
    event.type !== 'conversationTurnAdded' &&
    recordings.some(recording => recording.provisional)
  ) {
    recordings = recordings.map(recording => {
      if (
        !recording.provisional ||
        (event.type === 'transcriptionSegmentAdded' && recording.provisional.id !== event.id)
      )
        return recording;
      const { provisional: _draft, ...rest } = recording;
      return rest;
    });
  }
  const last = recordings.at(-1);
  if (event.type === 'provisionalTranscriptionSegmentAdded') {
    const { id, startMs, endMs, text } = event;
    if (
      !text.trim() ||
      !id ||
      startMs === undefined ||
      endMs === undefined ||
      !Number.isFinite(startMs) ||
      !Number.isFinite(endMs) ||
      startMs < 0 ||
      endMs < startMs
    )
      return recordings;
    const provisional: Interval = { id, text, startMs, endMs, provisional: true };
    const previous = last?.utterances.at(-1);
    if (
      !last ||
      last.sourceId !== event.speaker ||
      (!last.turns.at(-1)?.pending && previous && endMs < previous.startMs)
    ) {
      return [
        ...recordings,
        { id, sourceId: event.speaker, utterances: [], turns: [], provisional },
      ];
    }
    return [...recordings.slice(0, -1), { ...last, provisional }];
  }
  if (event.type === 'conversationTurnAdded') {
    // One ingestion turn may span recording clocks. Finalize each recording's own
    // plotted portion; the aggregate event endpoints cannot be drawn on every clock.
    return recordings.map(recording => {
      const pending = recording.turns.at(-1);
      if (!pending?.pending) return recording;
      const { pending: _pending, ...completed } = pending;
      return { ...recording, turns: [...recording.turns.slice(0, -1), completed] };
    });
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
        {
          ...pending,
          text: `${pending.text} ${event.text}`,
          endMs: Math.max(pending.endMs, event.endMs),
        },
      ]
    : [...last.turns, { ...interval, pending: true }];
  return [
    ...recordings.slice(0, -1),
    { ...last, utterances: [...last.utterances, interval], turns },
  ];
};
