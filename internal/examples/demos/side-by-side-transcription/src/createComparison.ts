import type { TranscriptIngestionEvent } from '@katakit/transcript-ingestion';
import { createTranscriptInput } from './transcriptInput';

type History = {
  a: readonly TranscriptIngestionEvent[];
  b: readonly TranscriptIngestionEvent[];
};

/** One visit owns both logs. Only the recording lifecycle is shared between panels. */
export const createComparison = (history?: History) => {
  const a = createTranscriptInput(history?.a);
  const b = createTranscriptInput(history?.b);
  return {
    a,
    b,
    flush: () => {
      a.flush();
      b.flush();
    },
    close: () => {
      a.close();
      b.close();
    },
  };
};

export type Comparison = ReturnType<typeof createComparison>;
