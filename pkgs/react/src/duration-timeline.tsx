import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { DurationTimelinePlot } from './dev-tools/duration-timeline';
import { durationTimelineStyles } from './dev-tools/duration-timeline-styles';

/** A caller-owned interval on one shared, nonnegative millisecond clock. */
export type DurationTimelineInterval = {
  /** Stable within its lane, including while a pending interval becomes complete. */
  id: string;
  /** Short accessible name, for example "Turn 1". */
  label: string;
  /** Content displayed on the bar and in the selected interval's details. */
  text: string;
  /** Inclusive start in milliseconds; must be finite and nonnegative. */
  startMs: number;
  /** End in milliseconds; must be finite and at least startMs. Equal endpoints render a marker. */
  endMs: number;
  /** Draw an unfinished interval with a dashed outline, without extending its supplied end time. */
  pending?: boolean;
  /** Revisable text on a recognizer-supplied interval. Shows a Provisional label and word fragments;
   * individual words are not positioned or sized as timed intervals. Takes precedence over pending. */
  provisional?: boolean;
};

/** One named track of intervals. Empty tracks remain visible. */
export type DurationTimelineLane = {
  /** Stable identifier unique within the timeline. */
  id: string;
  /** Visible and accessible lane name. */
  label: string;
  /** Caller-owned intervals; overlapping intervals are stacked within the lane. */
  intervals: readonly DurationTimelineInterval[];
};

/** Inputs for the embedded duration timeline. */
export type KatakitDurationTimelineProps = {
  /** Tracks using the same time origin. Keep independent recording clocks in separate instances. */
  lanes: readonly DurationTimelineLane[];
  /** Accessible name for the plot. Defaults to "Duration timeline". */
  label?: string;
  /** Visible description of the clock, for example "Audio time". Defaults to "Time". */
  timeLabel?: string;
};

/**
 * Render caller-supplied intervals with DevTools' pan, zoom, Fit and Follow interactions.
 * This production-capable view installs no recorder and subscribes to no runtime. The host
 * owns data and capture. Key the component when replacing its clock or session to reset
 * selection and viewport. Unmounting releases its resize and input listeners.
 * Styles are bundled inside a shadow root and inherit the host's --color-* theme tokens.
 */
export const KatakitDurationTimeline = (props: KatakitDurationTimelineProps) => {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const host = useCallback((node: HTMLDivElement | null) => {
    if (node) setRoot(node.shadowRoot ?? node.attachShadow({ mode: 'open' }));
  }, []);
  return (
    <div ref={host} data-katakit-duration-timeline="">
      {root &&
        createPortal(
          <>
            <style>{durationTimelineStyles}</style>
            <DurationTimelinePlot {...props} />
          </>,
          root
        )}
    </div>
  );
};
