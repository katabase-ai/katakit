import { useState } from 'react';
import type { TimelineItem, TimelineProps } from './index';
import { rulerTicks } from './time';
import { timelinePadding as pad, useTimelineViewport } from './use-timeline-viewport';

const seconds = (ms: number) => `${Number((ms / 1000).toFixed(3))}s`;
const status = (item: TimelineItem) =>
  item.kind === 'text' ? 'Provisional' : item.kind === 'interval' && item.pending ? 'Pending' : '';
const startOf = (item: TimelineItem) => (item.kind === 'interval' ? item.startMs : item.timeMs);
const endOf = (item: TimelineItem) =>
  item.kind === 'interval'
    ? item.endMs
    : item.kind === 'text'
      ? (item.endMs ?? item.timeMs)
      : item.timeMs;
const validItem = (item: TimelineItem) =>
  Number.isFinite(startOf(item)) && Number.isFinite(endOf(item)) && endOf(item) >= startOf(item);

// Reserve each marker's hit area and draft's text width when stacking intervals.
const layoutItems = (
  items: readonly TimelineItem[],
  px: number,
  length: number,
  origin: number,
  end: number
) => {
  const ends: number[] = [];
  type Entry = { item: TimelineItem; x: number; width: number; row: number };
  const placed: Entry[] = [];
  const groups: Entry[][] = [];
  const points = items
    .filter(item => item.kind === 'point')
    .toSorted((a, b) => startOf(a) - startOf(b));
  for (const item of points) {
    const x = (startOf(item) - origin) * px;
    const last = groups.at(-1);
    const entry = { item, x, width: 22, row: 0 };
    if (last && x - last[0]!.x < 16) last.push(entry);
    else groups.push([entry]);
  }
  const plotUnits = [
    ...items
      .filter(item => item.kind !== 'point')
      .map(item => [
        { item, x: (Math.max(startOf(item), origin) - origin) * px, width: 0, row: 0 },
      ]),
    ...groups,
  ].toSorted((a, b) => a[0]!.x - b[0]!.x);
  for (const group of plotUnits) {
    const first = group[0]!;
    const { item, x } = first;
    const width =
      item.kind === 'text'
        ? Math.max(12, length - pad - x)
        : item.kind === 'point'
          ? 22
          : Math.max(12, (Math.min(item.endMs, end) - Math.max(item.startMs, origin)) * px);
    let row = ends.findIndex(end => end + 4 <= x);
    if (row < 0) row = ends.length;
    ends[row] = x + width;
    for (const entry of group) {
      entry.row = row;
      entry.width = width;
      placed.push(entry);
    }
  }
  return { placed, groups, height: Math.max(54, ends.length * 36 + 18) };
};

/** Shared plot, exported only within the package for focused interaction tests. */
export const TimelinePlot = ({
  lanes,
  items,
  originMs,
  endMs,
  playheadMs,
  selectedId,
  onSelect,
  onPreview,
  visibleLaneIds,
  onVisibleLanesChange,
  showDetails = true,
  label = 'Timeline',
  timeLabel = 'Time',
  timeLabelMode = 'relative',
  emptyLabel = 'No items yet.',
}: TimelineProps) => {
  const laneIds = new Set(lanes.map(lane => lane.id));
  const retained = items.filter(item => laneIds.has(item.laneId) && validItem(item));
  const origin =
    originMs !== undefined && Number.isFinite(originMs)
      ? originMs
      : retained.reduce((start, item) => Math.min(start, startOf(item)), Infinity);
  const start = Number.isFinite(origin) ? origin : 0;
  const last =
    endMs !== undefined && Number.isFinite(endMs)
      ? endMs
      : retained.reduce((end, item) => Math.max(end, endOf(item)), -Infinity);
  const end = Number.isFinite(last) ? last : start;
  const valid = retained.filter(item =>
    item.kind === 'interval'
      ? end >= start && endOf(item) >= start && startOf(item) <= end
      : startOf(item) >= start && startOf(item) <= end
  );
  const duration = Math.max(valid.every(item => item.kind === 'point') ? 100 : 1000, end - start);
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
  const [internalSelection, setInternalSelection] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [filter, setFilter] = useState(false);
  const [laneQuery, setLaneQuery] = useState('');
  const activeId = selectedId === undefined ? internalSelection : selectedId;
  const selected = valid.find(item => item.id === activeId);
  const shown = (laneId: string) =>
    visibleLaneIds ? visibleLaneIds.includes(laneId) : !hidden.has(laneId);
  const visible = lanes.filter(lane => shown(lane.id));
  const ticks = rulerTicks(offset, width, px).filter(tick => tick <= end - start);
  const labelTime = (ms: number) => seconds(ms - (timeLabelMode === 'relative' ? start : 0));
  const choose = (id: string | null) => {
    if (selectedId === undefined) setInternalSelection(id);
    onSelect?.(id);
    if (id !== null) setFollow(false);
  };
  const toggleLane = (id: string) => {
    const ids = lanes
      .filter(lane => (lane.id !== id ? shown(lane.id) : !shown(id)))
      .map(lane => lane.id);
    if (visibleLaneIds === undefined)
      setHidden(new Set(lanes.filter(lane => !ids.includes(lane.id)).map(lane => lane.id)));
    onVisibleLanesChange?.(ids);
  };
  return (
    <section className="timeline" aria-label={label}>
      <div className="toolbar">
        {timeLabelMode !== 'hidden' && <span className="clock">{timeLabel}</span>}
        <div className="tools">
          <button type="button" aria-pressed={filter} onClick={() => setFilter(!filter)}>
            Lanes ({visible.length})
          </button>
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
      {filter && (
        <div className="lane-picker" aria-label="Lane visibility">
          <input
            aria-label="Search lanes"
            placeholder="Find a lane…"
            value={laneQuery}
            onChange={event => setLaneQuery(event.target.value)}
          />
          <div className="lane-options">
            {lanes
              .filter(lane =>
                `${lane.label} ${lane.id}`.toLowerCase().includes(laneQuery.trim().toLowerCase())
              )
              .map(lane => (
                <label key={lane.id}>
                  <input
                    type="checkbox"
                    checked={shown(lane.id)}
                    onChange={() => toggleLane(lane.id)}
                  />
                  {lane.label}
                </label>
              ))}
          </div>
        </div>
      )}
      <div
        className="viewport"
        ref={viewport}
        tabIndex={0}
        aria-label="Scrollable timeline"
        {...handlers}
      >
        <div className={timeLabelMode === 'hidden' ? 'ruler ruler-compact' : 'ruler'}>
          <div className="lane-label" ref={heading} />
          <div className="ticks" style={{ width: length }} aria-hidden="true">
            {timeLabelMode !== 'hidden' &&
              ticks.map(tick => (
                <span key={tick} style={{ left: pad + tick * px }}>
                  {labelTime(start + tick)}
                </span>
              ))}
          </div>
        </div>
        {visible.map(lane => {
          const laneItems = valid.filter(item => item.laneId === lane.id);
          const { placed, groups, height } = layoutItems(laneItems, px, length, start, end);
          const playhead =
            playheadMs !== undefined &&
            Number.isFinite(playheadMs) &&
            playheadMs >= start &&
            playheadMs <= end;
          return (
            <div
              className="lane"
              key={lane.id}
              data-color={lanes.indexOf(lane) % 2}
              style={lane.color ? ({ '--lane': lane.color } as React.CSSProperties) : undefined}
            >
              <div className="lane-label">
                <span className="key" />
                <span>
                  {lane.label}
                  {laneItems.some(item => status(item)) && (
                    <span className="lane-status">
                      {laneItems.some(item => item.kind === 'text') ? 'Provisional' : 'Pending'}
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
                {playhead && (
                  <span
                    className="playhead"
                    aria-label="Playhead"
                    style={{ left: pad + (playheadMs - start) * px }}
                  />
                )}
                {placed
                  .filter(entry => entry.item.kind !== 'point')
                  .map(({ item, x, width: barWidth, row }) => (
                    <button
                      type="button"
                      className={item.kind === 'text' ? 'provisional-text' : 'interval'}
                      key={item.id}
                      data-pending={item.kind === 'interval' && Boolean(item.pending)}
                      data-provisional={item.kind === 'text'}
                      data-point={item.kind === 'interval' && item.startMs === item.endMs}
                      aria-pressed={selected?.id === item.id}
                      aria-label={`${item.label}${status(item) ? ` (${status(item).toLowerCase()})` : ''}: ${item.text ?? ''}${timeLabelMode === 'hidden' ? '' : `, ${labelTime(startOf(item))}–${labelTime(endOf(item))}`}`}
                      title={`${item.label}${status(item) ? ` (${status(item).toLowerCase()})` : ''}: ${item.text ?? ''}`}
                      style={{
                        left: pad + x,
                        top: 12 + row * 36,
                        width: item.kind === 'text' ? undefined : barWidth,
                        maxWidth: item.kind === 'text' ? barWidth : undefined,
                      }}
                      onClick={() => choose(item.id)}
                      onPointerEnter={() => onPreview?.(item.id)}
                      onPointerLeave={() => onPreview?.(null)}
                      onFocus={() => onPreview?.(item.id)}
                      onBlur={() => onPreview?.(null)}
                    >
                      <span>
                        {item.kind === 'interval' && item.pending
                          ? `Pending · ${item.text ?? ''}`
                          : item.text}
                      </span>
                    </button>
                  ))}
                {groups.map(group => {
                  const first = group[0]!;
                  const selectedIndex = group.findIndex(entry => entry.item.id === activeId);
                  const target = group[(selectedIndex + 1) % group.length]!.item;
                  return (
                    <button
                      type="button"
                      className="point"
                      key={first.item.id}
                      data-cluster={group.length > 1}
                      style={{ left: pad + first.x, top: 12 + first.row * 36 }}
                      aria-pressed={group.some(entry => entry.item.id === activeId)}
                      aria-label={`${lane.label}, ${timeLabelMode === 'hidden' ? '' : `${labelTime(startOf(first.item))}, `}${group.length} ${group.length === 1 ? 'event' : 'events; click to cycle'}`}
                      onClick={() => choose(target.id)}
                      onPointerEnter={() => onPreview?.(first.item.id)}
                      onPointerLeave={() => onPreview?.(null)}
                      onFocus={() => onPreview?.(first.item.id)}
                      onBlur={() => onPreview?.(null)}
                    >
                      {group.length > 1 ? group.length : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {!valid.length && <p className="empty">{emptyLabel}</p>}
      {valid.length > 0 && !visible.length && (
        <p className="empty">All lanes are hidden. Choose Lanes to restore them.</p>
      )}
      {showDetails && selected && (
        <div className="inspection" aria-live="polite">
          <div className="inspection-heading">
            <span>
              {selected.label}
              {status(selected) ? ` · ${status(selected)}` : ''}
            </span>
            <button type="button" aria-label="Close item details" onClick={() => choose(null)}>
              ×
            </button>
          </div>
          {selected.text && <p>{selected.text}</p>}
          {timeLabelMode !== 'hidden' && (
            <span className="timing">
              {selected.kind === 'point'
                ? labelTime(selected.timeMs)
                : `${labelTime(startOf(selected))}–${labelTime(endOf(selected))} · ${seconds(endOf(selected) - startOf(selected))}`}
            </span>
          )}
        </div>
      )}
    </section>
  );
};
