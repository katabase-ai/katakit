# Timeline

`Timeline` from `@katakit/react` plots point events, duration intervals, and revisable
time-anchored text. The caller supplies lanes and items on one millisecond clock; the widget
owns its viewport and basic selection UI, not the runtime or input source. See
[Developer widgets](../../developer-widgets.md) for the view boundary.

## Use Timeline

```tsx
import { Timeline } from '@katakit/react';

<Timeline
  timeLabel="Audio time"
  lanes={[
    { id: 'utterances', label: 'Utterances' },
    { id: 'turns', label: 'Turns' },
  ]}
  items={[
    { kind: 'point', id: 'capture:1', laneId: 'utterances', label: 'Capture started', timeMs: 0 },
    {
      kind: 'interval',
      id: 'utterance:one',
      laneId: 'utterances',
      label: 'Utterance 1',
      text: 'Hello.',
      startMs: 1000,
      endMs: 2000,
    },
    {
      kind: 'interval',
      id: 'turn:one',
      laneId: 'turns',
      label: 'Turn 1',
      text: 'Hello.',
      startMs: 1000,
      endMs: 2000,
      pending: true,
    },
  ]}
/>;
```

`lanes` and `items` are required. Lane IDs are unique within the timeline; **item IDs must
be unique across all lanes**, including when a draft becomes final. Items with a missing lane,
invalid time, or an endpoint before their start are omitted. Equal interval endpoints render
a marker. Points within 16 pixels on one lane cluster; clicking a cluster cycles its items.
Overlapping interval hit areas stack, and empty lanes remain visible.

`originMs` defaults to zero. Item timestamps, `playheadMs`, and `originMs` must be in the
same coordinate system. The plot shows nonnegative offsets from origin; keep that origin
stable when items are filtered or old data is discarded. The transcription demo currently
uses a separate audio clock for each recording, selecting one recording at a time. DevTools
uses a fixed origin from its first captured delivery rather than resetting zero when its
retained buffer drops older entries. Neither adapter treats delivery time as audio time.

## Presentation and interaction

Pending intervals have dashed outlines and retain their supplied endpoints; the widget
never extends a bar to wall-clock time. A `kind: 'text'` item uses `timeMs` as an anchor,
not as the width of a duration bar. It may include `endMs` for accessible timing. Revise
its text as recognition changes, then replace it with a `kind: 'interval'` item using the
same ID to preserve selection.

Fit shows zero through the latest supplied endpoint and enables Follow. Zooming or selecting an item pauses
Follow; manual panning away from the latest edge pauses it too. The Lanes control searches and toggles
visibility without changing the input. `visibleLaneIds` makes visibility externally
controlled; `onVisibleLanesChange` reports the new list. Lane order follows `lanes`.

Selection is internal unless `selectedId` is supplied; use `null` to explicitly select
nothing. `onSelect` receives an item ID or `null` when details close. `onPreview` receives
an ID on pointer hover or keyboard focus, and `null` when it ends. `showDetails={false}`
hides basic selected-item details for callers with their own inspector. `playheadMs` draws
an independent marker; selecting an item does not move it. `label` sets the accessible
name, `timeLabel` names the clock, and `emptyLabel` replaces "No items yet."

Styles are bundled inside a shadow root; no consumer stylesheet or utility framework is
needed. The widget uses system fonts and inherits host `--color-paper`, `--color-paper-2`,
`--color-ink`, `--color-muted`, `--color-rule`, `--color-accent`, `--color-accent-wash`, and
`--color-success` tokens with light fallbacks. Lanes can set their own `color`.

## Ownership and lifecycle

`Timeline` subscribes to no observable and installs no capture recorder. It releases
its resize observer and input listeners on unmount, but never stops the runtime or
microphone. Subscribe to your projections outside the widget and pass the current
`lanes` and `items`. The transcription demo's `TranscriptTimeline` and DevTools' delivery
adapter illustrate two source-specific mappings. Key the widget when switching
independent clocks or sessions to reset selection and zoom.
