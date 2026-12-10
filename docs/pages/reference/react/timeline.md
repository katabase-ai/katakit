# Timeline

`Timeline` from `@katakit/react` renders caller-supplied point events, duration
intervals, and revisable text on one millisecond clock. Use it to inspect timed
application data; the host owns the data source and clock. See
[Developer widgets](../../developer-widgets.md) for that ownership boundary.

![An audio-time timeline with Utterances and Turns lanes, point events, completed utterances, provisional text, and a pending turn.](/widgets/timeline.png)

The preview uses fixed sample data, not a microphone or live recognizer. In the
local docs viewer, change the scenario to see an empty plot, a revisable draft,
or a finalized interval. Remove the start points to see the automatic origin
shift, or set explicit Origin and End bounds to preserve zero, clip bars, or
reserve empty time. Switch Time labels between relative, absolute, and hidden;
remove the start points to see relative labels rebase while absolute labels
keep their caller-clock values. Toggle Show playhead to display an independent clock position.
Select an item to inspect its text and timing; turn off Show details to hide
that panel. You can also try Lanes, Fit, Follow, and zoom in the widget.

## Use Timeline

```tsx
import { Timeline, type TimelineItem } from '@katakit/react';

const items: TimelineItem[] = [
  { kind: 'point', id: 'capture:1', laneId: 'utterances', label: 'Capture started', timeMs: 0 },
  {
    kind: 'interval',
    id: 'utterance:1',
    laneId: 'utterances',
    label: 'Utterance 1',
    text: 'Hello.',
    startMs: 1000,
    endMs: 1800,
  },
  {
    kind: 'text',
    id: 'utterance:2',
    laneId: 'utterances',
    label: 'Utterance 2',
    text: 'And…',
    timeMs: 2200,
    endMs: 2500,
  },
  {
    kind: 'interval',
    id: 'turn:1',
    laneId: 'turns',
    label: 'Turn 1',
    text: 'Hello.',
    startMs: 1000,
    endMs: 1800,
    pending: true,
  },
];

<Timeline
  timeLabel="Audio time"
  originMs={0}
  lanes={[
    { id: 'utterances', label: 'Utterances' },
    { id: 'turns', label: 'Turns' },
  ]}
  items={items}
/>;
```

The host supplies `lanes` and `items` and updates items when its data changes.
Lane IDs identify tracks; item IDs must be unique **across all lanes**. To
finalize Utterance 2, replace its `kind: 'text'` item with an interval using
the same ID and the recognizer's actual `startMs` and `endMs`. That preserves
selection. The widget never subscribes to the recognizer or infers audio
timing from delivery timestamps.

## Configuration

All timestamps, optional `originMs` and `endMs` bounds, and `playheadMs` use the
same caller-owned millisecond coordinates. By default, zero is the earliest
retained item's start and the range ends at the latest retained item's endpoint.
Item order and hidden lanes do not change those bounds; removing the earliest
or latest item can. Pass `originMs={0}` to keep a recording's audio zero, or
`endMs={60_000}` to reserve a full minute. An explicit end must be at or after
the origin. With no items and no bounds, the range starts and ends at zero.

Items outside the range are omitted; intervals crossing a bound are clipped
visually, while their selection details retain their original endpoints and
duration. Items with a missing lane, non-finite time, or an end before their
start are omitted. Equal endpoints render a marker. The transcription demo
selects one recording's audio clock at a time; DevTools uses an independent
delivery clock. The widget does not align recordings.

`timeLabelMode` controls how times appear without moving items or changing the
range. `relative` (the default) labels ticks, item accessibility names, and
selection details in seconds from the origin. `absolute` uses seconds in the
caller-supplied millisecond coordinates instead, **not** a formatted date or
wall-clock time. `hidden` removes the clock heading, tick labels, item timing
details, and timing from accessibility names, and compacts the empty ruler row; it keeps the grid, positions, playhead,
and selection. Durations in the details panel remain elapsed seconds in both
visible modes. A caller can retain the underlying times regardless of mode.

A point marks a single instant. Nearby points on one lane cluster and can be
cycled. An interval spans its supplied endpoints, including while `pending`;
pending bars never grow to wall-clock time. Text anchors at `timeMs` without a
duration-shaped bar; optional `endMs` supplies its timing detail. Overlapping
items stack so each remains selectable, and empty lanes remain visible.

Fit shows the derived or explicit range and enables Follow. Zooming,
selecting an item, or panning away pauses Follow. Lanes searches and toggles
visibility without changing the data. Pass `visibleLaneIds` and
`onVisibleLanesChange` to control visibility externally; otherwise it is local
to the widget. Selection is likewise local unless `selectedId` is supplied;
`null` explicitly selects nothing, and `onSelect` reports an ID or `null`.
`showDetails={false}` hides the basic item inspector for callers with their
own. `playheadMs` is independent of selection.

## Presentation and accessibility

The widget bundles its styles inside a shadow root. It inherits the host's
`--color-paper`, `--color-paper-2`, `--color-ink`, `--color-muted`,
`--color-rule`, `--color-accent`, `--color-accent-wash`, and `--color-success`
tokens with light fallbacks; each lane may also set `color`. No consumer CSS
toolchain or external font is needed.

`label` names the timeline region (default “Timeline”); `timeLabel` names its
visible clock when labels are shown (default “Time”); `emptyLabel` replaces “No items yet.” Item buttons,
point clusters, and controls are keyboard operable. `onPreview` reports an
item ID on hover or focus and `null` when preview ends. The host supplies any
visible heading and labels meaningful to its data. For the exact prop types,
see the `TimelineProps`, `TimelineItem`, and `TimelineLane` declarations exported
by `@katakit/react`.

## Ownership and lifecycle

`Timeline` installs no recorder and subscribes to no observable. Unmounting
releases its resize observer and input listeners; it does not stop a runtime or
microphone. The host owns subscriptions, input, and storage. Key the widget when
switching independent clocks or sessions to reset zoom and selection. The
transcription demo's `TranscriptTimeline` and DevTools' delivery adapter show
source-specific mappings outside the renderer.
