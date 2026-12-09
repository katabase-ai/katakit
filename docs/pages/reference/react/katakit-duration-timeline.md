# KatakitDurationTimeline

`KatakitDurationTimeline` from `@katakit/react` renders caller-owned intervals inline,
including in production. The application supplies the data and owns capture and runtime
lifetime. See [Developer widgets](../../developer-widgets.md) for the shared view boundary.

## Use KatakitDurationTimeline

```tsx
import { KatakitDurationTimeline } from '@katakit/react';

<KatakitDurationTimeline
  timeLabel="Audio time"
  lanes={[
    {
      id: 'utterances',
      label: 'Utterances',
      intervals: [{ id: 'one', label: 'Utterance 1', text: 'Hello.', startMs: 1000, endMs: 2000 }],
    },
    {
      id: 'turns',
      label: 'Turns',
      intervals: [
        { id: 'one', label: 'Turn 1', text: 'Hello.', startMs: 1000, endMs: 2000, pending: true },
      ],
    },
  ]}
/>;
```

`lanes` is required. Supply its intervals from application-owned projections and update
the props as those projections change. All lanes in one instance use the same nonnegative
millisecond clock. An interval's `endMs` must be at least its `startMs`; invalid intervals
are omitted. Equal endpoints render a point, overlapping hit areas stack, and empty lanes
remain visible.

## Presentation and accessibility

Pending intervals are labeled Pending, have unfilled dashed outlines, and retain the
supplied endpoint: the view never invents an audio duration by extending a bar to wall-clock time.

Set `provisional: true` to show revisable plain text at the supplied start, with a
Provisional lane label. It has no duration bar or word chips. Replace the text and endpoints
as recognition revises them; clear the flag on finalization to replace the text with a
duration bar for that interval. Retain its ID to preserve selection. Provisional takes
precedence over Pending when both flags are set.

Selecting a bar pauses Follow and reveals its text, endpoints, and duration. Stable lane
and interval IDs preserve selection as data changes, including pending-to-complete
transitions. Fit restores the full range and Follow. Pan and zoom use the same interactions
as [DevTools](katakit-dev-tools.md#inspect-deliveries).

`label` supplies the plot's accessible name and defaults to "Duration timeline".
`timeLabel` describes the clock visibly and defaults to "Time". Intervals are keyboard-focusable
buttons with accessible names containing their label, status, text, and endpoints; selected
details are announced politely. When all lanes are empty, the view shows "No intervals yet."

Styles ship inside a shadow root, use system fonts, and inherit the host's `--color-paper`,
`--color-paper-2`, `--color-ink`, `--color-muted`, `--color-rule`, `--color-accent`,
`--color-accent-wash`, and `--color-success` tokens with light-theme fallbacks. No CSS or
utility-framework setup is needed in the consumer.

## Ownership and lifecycle

The widget installs no recorder, captures no stacks, and subscribes to no runtime observables.
Unmounting releases its resize observer and input listeners. The host owns subscriptions,
capture, and the runtime.

Key the component when changing sessions or independent clocks to reset selection and zoom.
The transcription demo selects one recording at a time because restarting recognition resets
its audio clock.
