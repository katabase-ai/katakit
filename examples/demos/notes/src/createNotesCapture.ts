import type { SpeechEvents } from './ui/TranscriptionModel';
import { createNotesDemo } from './createNotesDemo';

/** One standalone visit accepts speech only while its microphone is recording. */
export const createNotesCapture = () => {
  const runtime = createNotesDemo();
  let sourceId: string | undefined;
  let closed = false;
  return {
    runtime,
    turnEnd: runtime.completeTurn,
    start: () => {
      if (!closed) sourceId = crypto.randomUUID();
    },
    segment: (segment: SpeechEvents['segment']) => {
      if (sourceId) runtime.ingestSegment({ ...segment, sourceId, id: crypto.randomUUID() });
    },
    provisionalSegment: ({ text }: SpeechEvents['provisionalSegment']) => {
      if (sourceId) runtime.updateProvisional(text);
    },
    stop: () => {
      sourceId = undefined;
      runtime.flush();
    },
    close: () => {
      closed = true;
      sourceId = undefined;
      runtime.close();
    },
  };
};
