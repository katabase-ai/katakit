import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { TimelinePlot } from './plot';
import { timelineStyles } from './styles';

/** A named track. Its ID must be unique within the timeline. */
export type TimelineLane = { id: string; label: string; color?: string };

/** Items use one caller-owned millisecond clock; IDs are unique across all lanes and kinds. */
export type TimelineItem = {
  id: string;
  laneId: string;
  label: string;
  text?: string;
} & (
  | { kind: 'point'; timeMs: number }
  | { kind: 'interval'; startMs: number; endMs: number; pending?: boolean }
  | { kind: 'text'; timeMs: number; endMs?: number }
);

/** Caller-owned data and bounded view controls. No recorder or runtime is installed. */
export type TimelineProps = {
  lanes: readonly TimelineLane[];
  items: readonly TimelineItem[];
  /** Left bound and relative-time zero. Defaults to the earliest retained item's start. */
  originMs?: number;
  /** Right bound. Defaults to the latest retained item's end. Must be at or after the origin. */
  endMs?: number;
  /** An independently controlled position on the same clock; absent means no playhead. */
  playheadMs?: number;
  /** Omit for internal selection, or pass null to explicitly select nothing. */
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  /** Pointer hover and keyboard focus; null when preview ends. */
  onPreview?: (id: string | null) => void;
  /** Omit for internally managed lane visibility. */
  visibleLaneIds?: readonly string[];
  onVisibleLanesChange?: (ids: readonly string[]) => void;
  /** Show the widget's basic selection details; defaults to true. */
  showDetails?: boolean;
  /** Accessible name for the plot. Defaults to Timeline. */
  label?: string;
  /** Visible clock label. Defaults to Time. */
  timeLabel?: string;
  /** Time labels use origin-relative seconds (default), caller-clock seconds, or are hidden. Does not change item placement. */
  timeLabelMode?: 'relative' | 'absolute' | 'hidden';
  emptyLabel?: string;
};

/** Render points, intervals, and revisable text on one clock with bundled, isolated styles. */
export const Timeline = (props: TimelineProps) => {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const host = useCallback((node: HTMLDivElement | null) => {
    if (node) setRoot(node.shadowRoot ?? node.attachShadow({ mode: 'open' }));
  }, []);
  return (
    <div ref={host} data-katakit-timeline="">
      {root &&
        createPortal(
          <>
            <style>{timelineStyles}</style>
            <TimelinePlot {...props} />
          </>,
          root
        )}
    </div>
  );
};
