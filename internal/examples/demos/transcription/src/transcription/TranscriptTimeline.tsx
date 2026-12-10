import { useId, useState } from 'react';
import { Timeline, useObservableLatest, type TimelineItem } from '@katakit/react';
import type { createTranscriptionDemo } from './createTranscriptionDemo';
import styles from './transcription.module.css';

type Props = { runtime: ReturnType<typeof createTranscriptionDemo> };

export const TranscriptTimeline = ({ runtime }: Props) => {
  const recordings = useObservableLatest(runtime.timeline$);
  const heading = useId();
  // Only presentation state: no choice follows the latest recording; inspecting an older
  // recording never changes capture or transcript content.
  const [choice, setChoice] = useState<{ runtime: Props['runtime']; id: string }>();
  const recording =
    (choice?.runtime === runtime && recordings.find(item => item.id === choice.id)) ||
    recordings.at(-1);
  const lanes = [
    { id: 'utterances', label: 'Utterances' },
    { id: 'turns', label: 'Turns' },
  ];
  const utterances = [
    ...(recording?.utterances ?? []),
    ...(recording?.provisional ? [recording.provisional] : []),
  ];
  const items: TimelineItem[] = [
    ...utterances.map((item, index): TimelineItem =>
      item.provisional
        ? {
            kind: 'text',
            id: `utterance:${item.id}`,
            laneId: 'utterances',
            label: `Utterance ${index + 1}`,
            text: item.text,
            timeMs: item.startMs,
            endMs: item.endMs,
          }
        : {
            kind: 'interval',
            id: `utterance:${item.id}`,
            laneId: 'utterances',
            label: `Utterance ${index + 1}`,
            text: item.text,
            startMs: item.startMs,
            endMs: item.endMs,
          }
    ),
    ...(recording?.turns ?? []).map((item, index): TimelineItem => ({
      kind: 'interval',
      id: `turn:${item.id}`,
      laneId: 'turns',
      label: `Turn ${index + 1}`,
      text: item.text,
      startMs: item.startMs,
      endMs: item.endMs,
      pending: item.pending,
    })),
  ];
  return (
    <section className={styles.timeline} aria-labelledby={heading}>
      <div className={styles.timelineHeading}>
        <h2 id={heading}>Transcription timeline</h2>
        {recordings.length > 1 && (
          <select
            aria-label="Timeline recording"
            value={choice?.runtime === runtime ? choice.id : ''}
            onChange={event =>
              setChoice(event.target.value ? { runtime, id: event.target.value } : undefined)
            }
          >
            <option value="">Latest recording</option>
            {recordings.map((item, index) => (
              <option value={item.id} key={item.id}>
                Recording {index + 1}
              </option>
            ))}
          </select>
        )}
      </div>
      <Timeline
        key={recording?.id ?? 'empty'}
        lanes={lanes}
        items={items}
        originMs={0}
        label="Utterances and turns"
        timeLabel={`Audio time${recording ? ` · recording ${recordings.indexOf(recording) + 1}` : ''}`}
        emptyLabel="No intervals yet."
      />
    </section>
  );
};
