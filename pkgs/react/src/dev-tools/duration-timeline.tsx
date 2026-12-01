import { useState } from 'react';
import type { DurationTimelineInterval, KatakitDurationTimelineProps } from '../duration-timeline';
import { rulerTicks } from './time';
import { timelinePadding as pad, useTimelineViewport } from './use-timeline-viewport';

const seconds = (ms: number) => `${Number((ms / 1000).toFixed(3))}s`;
const status = (interval: DurationTimelineInterval) =>
  interval.provisional ? 'Provisional' : interval.pending ? 'Pending' : '';

// Stack overlapping hit areas too, so zero-duration and very short intervals remain selectable.
const layoutIntervals = (
  intervals: readonly DurationTimelineInterval[],
  px: number,
  length: number
) => {
  const ends: number[] = [];
  const items = intervals
    .toSorted((a, b) => a.startMs - b.startMs)
    .map(interval => {
      const x = interval.startMs * px;
      // Drafts occupy text space, not a duration-shaped bar. Reserve the remaining row
      // so another interval cannot cover the text; final bars use only audio duration.
      const width = interval.provisional
        ? Math.max(12, length - pad - x)
        : Math.max(12, (interval.endMs - interval.startMs) * px);
      let row = ends.findIndex(end => end + 4 <= x);
      if (row === -1) row = ends.length;
      ends[row] = x + width;
      return { interval, x, width, row };
    });
  return { items, height: Math.max(54, ends.length * 36 + 18) };
};

export const DurationTimelinePlot = ({
  lanes,
  label = 'Duration timeline',
  timeLabel = 'Time',
}: KatakitDurationTimelineProps) => {
  // Reject unusable geometry rather than allowing one malformed interval to corrupt the viewport.
  const valid = lanes.map(lane => ({
    ...lane,
    intervals: lane.intervals.filter(
      item =>
        Number.isFinite(item.startMs) &&
        Number.isFinite(item.endMs) &&
        item.startMs >= 0 &&
        item.endMs >= item.startMs
    ),
  }));
  const duration = valid.reduce(
    (end, lane) => lane.intervals.reduce((end, item) => Math.max(end, item.endMs), end),
    1000
  );
  const {
    viewport,
    heading,
    handlers,
    width,
    offset,
    px,
    length,
    follow,
    setFollow,
    zoom,
    fitRecording,
  } = useTimelineViewport(duration);
  const [selection, setSelection] = useState<{ lane: string; id: string }>();
  const selected = valid
    .find(lane => lane.id === selection?.lane)
    ?.intervals.find(item => item.id === selection?.id);
  const ticks = rulerTicks(offset, width, px);
  const empty = valid.every(lane => lane.intervals.length === 0);
  return (
    <section className="duration-timeline" aria-label={label}>
      <div className="toolbar">
        <span className="clock">{timeLabel}</span>
        <div className="tools">
          <button type="button" aria-pressed={follow} onClick={() => setFollow(!follow)}>
            Follow
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => zoom(0.5)}>
            −
          </button>
          <button type="button" onClick={fitRecording}>
            Fit
          </button>
          <button type="button" aria-label="Zoom in" onClick={() => zoom(2)}>
            +
          </button>
        </div>
      </div>
      <div
        className="viewport"
        ref={viewport}
        tabIndex={0}
        aria-label="Scrollable duration timeline"
        {...handlers}
      >
        <div className="ruler">
          <div className="lane-label" ref={heading} />
          <div className="ticks" style={{ width: length }} aria-hidden="true">
            {ticks.map(tick => (
              <span key={tick} style={{ left: pad + tick * px }}>
                {seconds(tick)}
              </span>
            ))}
          </div>
        </div>
        {valid.map((lane, index) => {
          const { items, height } = layoutIntervals(lane.intervals, px, length);
          return (
            <div className="lane" key={lane.id} data-color={index % 2}>
              <div className="lane-label">
                <span className="key" />
                <span>
                  {lane.label}
                  {lane.intervals.some(interval => interval.provisional || interval.pending) && (
                    <span className="lane-status">
                      {lane.intervals.some(interval => interval.provisional)
                        ? 'Provisional'
                        : 'Pending'}
                    </span>
                  )}
                </span>
              </div>
              <div
                className="track"
                style={{ width: length, height }}
                role="group"
                aria-label={lane.label}
              >
                {ticks.map(tick => (
                  <span className="grid-line" key={tick} style={{ left: pad + tick * px }} />
                ))}
                {items.map(({ interval, x, width: barWidth, row }) => (
                  <button
                    type="button"
                    className={interval.provisional ? 'provisional-text' : 'interval'}
                    key={interval.id}
                    data-pending={Boolean(interval.pending)}
                    data-provisional={Boolean(interval.provisional)}
                    data-point={!interval.provisional && interval.startMs === interval.endMs}
                    aria-pressed={selected?.id === interval.id && selection?.lane === lane.id}
                    aria-label={`${interval.label}${status(interval) ? ` (${status(interval).toLowerCase()})` : ''}: ${interval.text}, ${seconds(interval.startMs)}–${seconds(interval.endMs)}`}
                    title={`${interval.label}${status(interval) ? ` (${status(interval).toLowerCase()})` : ''}: ${interval.text}`}
                    style={{
                      left: pad + x,
                      top: 12 + row * 36,
                      width: interval.provisional ? undefined : barWidth,
                      maxWidth: interval.provisional ? barWidth : undefined,
                    }}
                    onClick={() => {
                      setSelection({ lane: lane.id, id: interval.id });
                      setFollow(false);
                    }}
                  >
                    <span>
                      {!interval.provisional && interval.pending
                        ? `Pending · ${interval.text}`
                        : interval.text}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {empty && <p className="empty">No intervals yet.</p>}
      {selected && (
        <div className="inspection" aria-live="polite">
          <div className="inspection-heading">
            <span>
              {selected.label}
              {status(selected) ? ` · ${status(selected)}` : ''}
            </span>
            <button
              type="button"
              aria-label="Close interval details"
              onClick={() => setSelection(undefined)}
            >
              ×
            </button>
          </div>
          <p>{selected.text}</p>
          <span className="timing">
            {seconds(selected.startMs)}–{seconds(selected.endMs)} ·{' '}
            {seconds(selected.endMs - selected.startMs)}
          </span>
        </div>
      )}
    </section>
  );
};
