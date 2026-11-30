import { useId, useState } from 'react';
import { Subscribe } from '@react-rxjs/core';
import { KatakitDurationTimeline, type DurationTimelineLane } from '@katakit/react';
import type { createTranscriptionDemo } from './createTranscriptionDemo';
import styles from './transcription.module.css';

type Props = { runtime: ReturnType<typeof createTranscriptionDemo> };

export const TranscriptTimeline = ({ runtime }: Props) => (
  <Subscribe source$={runtime.timelineState$}>
    <TimelineContent runtime={runtime} />
  </Subscribe>
);

const TimelineContent = ({ runtime }: Props) => {
  const recordings = runtime.useTimeline();
  const heading = useId();
  // Only presentation state: null follows the latest recording; inspecting an older
  // recording never changes capture or transcript content.
  const [choice, setChoice] = useState<{ runtime: Props['runtime']; id: string }>();
  const recording =
    (choice?.runtime === runtime && recordings.find(item => item.id === choice.id)) ||
    recordings.at(-1);
  const lanes: DurationTimelineLane[] = [
    {
      id: 'utterances',
      label: 'Utterances',
      intervals: [
        ...(recording?.utterances ?? []),
        ...(recording?.provisional ? [recording.provisional] : []),
      ].map((item, index) => ({
        ...item,
        label: `Utterance ${index + 1}`,
      })),
    },
    {
      id: 'turns',
      label: 'Turns',
      intervals:
        recording?.turns.map((item, index) => ({ ...item, label: `Turn ${index + 1}` })) ?? [],
    },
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
      <KatakitDurationTimeline
        key={recording?.id ?? 'empty'}
        lanes={lanes}
        label="Utterances and turns"
        timeLabel={`Audio time${recording ? ` · recording ${recordings.indexOf(recording) + 1}` : ''}`}
      />
    </section>
  );
};
