# AudioCaptureControls

`AudioCaptureControls` from `@katakit/react` combines an audio-level indicator,
a capture action, status, and optional error. Use its microphone mode for a direct
Start action, single-source mode to choose one input (including microphone), or
multiple-sources mode to present independently controlled inputs. The application
supplies the state and owns every input.

![Crossed-out microphone indicator beside the Add audio source selector, with no sources added.](/widgets/audio-capture-controls.png)

The interactive preview starts in Multiple sources with no captured inputs.
Choose a mode. Microphone has a simulated Start/Pause button. In One source,
click Microphone, Tab audio, or Uploaded clip to select and simulate starting it;
turn off **Start on selection** to require a separate Start click.
Multiple sources shows separate icon-only indicators and source cards.
Open Add audio source and preview an option without adding it; the card's explicit action
simulates adding another instance. Try Ignore/Resume on a tab without changing a
playing clip. Choose Loading or Permission error for disabled and alert states.
The fixture never requests audio access or starts capture.

## Use AudioCaptureControls

Microphone mode is the default. This complete example changes presentation state
only. In an application, connect `onToggle` to the capture owner and update the
displayed state from its results.

```tsx
import { useState } from 'react';
import { AudioCaptureControls } from '@katakit/react';

function SimulatedCapture() {
  const [active, setActive] = useState(false);

  return (
    <AudioCaptureControls
      active={active}
      level={active ? 0.36 : 0}
      buttonText={active ? 'Pause' : 'Start'}
      status={active ? 'Listening (simulated)' : 'Microphone off'}
      onToggle={() => setActive(value => !value)}
    />
  );
}
```

## Configuration

Set `mode="single-source"` and supply described `sources`, a controlled `value`
(`null` for the initial prompt), `sourceLabel`, and `onSourceChange`. The callback
receives `{ start: true }` by default; set `startOnSelect={false}` to request
selection without starting, leaving the outer Start button as a second click.
This simulated callback only updates presentation state:

```tsx
import { useState } from 'react';
import { AudioCaptureControls } from '@katakit/react';

const sources = [
  { value: 'microphone', label: 'Microphone', description: 'Speak into your microphone.' },
  { value: 'tab', label: 'Tab audio', description: 'Share a browser tab playing speech.' },
  { value: 'clip', label: 'Uploaded clip', description: 'Choose a recording from this device.' },
] as const;

function SimulatedSourceCapture() {
  const [source, setSource] = useState<(typeof sources)[number]['value'] | null>(null);
  const [active, setActive] = useState(false);
  return (
    <AudioCaptureControls
      mode="single-source"
      sources={sources}
      sourceLabel="Choose audio source"
      value={source}
      onSourceChange={(next, { start }) => {
        setSource(next);
        setActive(start);
      }}
      active={active}
      buttonText={active ? 'Pause' : 'Start'}
      status={active ? 'Listening (simulated)' : 'Audio off'}
      onToggle={() => setActive(value => !value)}
    />
  );
}
```

For `mode="multiple-sources"`, provide `sources` with a required host-wired
`action` for each Add source card, and an `instances` array. An instance has a
stable, unique `id`, a `source` matching an option, a visible `label` and `status`,
`active`, optional `ignored`, `transcribing`, `level` and `error`, and host-wired
`actions` for its card. Two instances can have the same source type (for example,
two files or two tabs); they must have different IDs. This mode has no shared meter, Start button,
`values`, or `onSourcesChange`. The widget does not open files, capture audio, mix
streams, or create instances by itself.

Previewing or choosing an Add source card changes only the description. The
card's Upload file or Choose tab callback must request the browser chooser in
that click; add an instance only after a valid file or audio-enabled tab grant.
Cancellation leaves `instances` unchanged. An add error can be shown through
`error`. Keep file and tab instances independent, including their resource
lifetimes and transcript admission.

With no instances, the widget shows a crossed-out microphone indicator beside
the **Add audio source** selector. Each added instance replaces that empty state
with an icon-only microphone-shaped indicator, reflecting its own activity and
level regardless of whether the source is a file, tab, or microphone. Click an
indicator to reveal its name, a transcription-status dot, and horizontal icon
buttons in a card. A caret points back to the indicator; hover or focus the dot
to see **Transcribing** or **Not Transcribing**. The card still shows other
host-supplied statuses, such as **Paused** or **Ignored — tab still shared**.
Hover or focus an action button to see its label; its accessible name is always
available. Known labels (Start, Play, Pause, Ignore, Resume, Remove) use matching
Lucide icons. For custom or translated labels, provide the action's optional
`icon` (for example, `icon: 'volume-x'`) so the symbol stays meaningful. The
widget bundles these SVGs; consumers need no icon package. The `transcribing`
property defaults to `active && !ignored`; set it explicitly if transcription
can differ from audio admission. The Add audio source selector stays available
for further instances. An instance with an `error` shows a marker on its indicator,
with the full error in its card and an accessible alert even while the card is closed.

For a file instance, supply Play/Pause and Remove actions; for a microphone,
Start/Pause and Remove. A tab offers Ignore/Resume and Remove, not Pause or
Replace. **Ignore keeps the browser tab shared** while the host stops admitting
its audio; it drains audio already in flight, and Resume accepts only new audio
without reopening the picker. Mark the instance `ignored` so its indicator is
visibly inactive, and make `status` explain that it is still shared. Remove
stops and drains only that instance before deleting it from `instances`. If the
browser ends sharing, update or remove that instance; Resume cannot revive an
ended grant. The widget's callbacks do not perform this resource work for you.

Each source needs a unique string `value`, visible `label`, and `description`.
Microphone can be one of the selectable sources in single-source mode; the direct
microphone mode simply omits the selector.
Single-source `value` is an option or `null` for **Choose audio source**. Hover,
focus, and arrow keys preview descriptions without selecting or starting. Clicking
an option, or pressing Enter on the preview, calls `onSourceChange(value, { start })`
in that activation gesture. There is no separate card action. The host decides
when to update the controlled value, start capture, and accept consent. Request
file or tab pickers synchronously in that callback, **before** any awaited drain;
on cancellation leave the old source and controlled value intact. After a valid
grant, stop and drain the previous input before handing over to the new input.
For manual-start mode, the host can commit the value without starting and handle
the outer Start action separately. The widget disables Start while `value` is null.
A single-source option's optional `action.disabled`
disables it; its `onClick` is not used. In Multiple sources, each option still
requires a host-wired card action. The outer capture button belongs only to
Microphone and One source.

For Microphone and One source, the host determines `buttonText`, `status`, and
what `onToggle` does during downloads, permission requests, cancellation, and
retries. Set `disabled` when the whole widget is unavailable; it disables the
selector, capture action, and source cards. Disable one instance action using
that action's own `disabled` property instead. Pass `error` for a host error,
and clear it when the problem is resolved.

The direct `level` or an instance's `level` defaults to zero and follows the
[indicator's normalization rules](microphone-indicator.md#configuration).

## Presentation and accessibility

In Microphone and One source, `buttonLabel` defaults to the visible `buttonText`; override it when the action
needs a fuller accessible name. The native button supports keyboard activation.
`status` is announced politely and describes the button. `error` is announced as
an alert when present.

In source modes, `sourceLabel` names the combobox. Arrow keys, Home/End, and
initial-letter keys preview options. In One source, Enter on the preview or
activating an option requests selection; in Multiple sources, only the card
button invokes an Add source action. Escape or moving focus outside dismisses without a change.
Each icon-only instance button has an accessible
name including its source name and status. Activating it opens a card beneath
the indicator (above it if needed to remain visible) with an anchored caret,
transcription-status dot, and labeled icon buttons in a horizontal row. Tab
between buttons; Escape closes the card and returns focus to its indicator. The button labels
and `status` describe what the host will do; an ignored tab must not be
described as stopped.

The controls bundle their styles in a shadow root. They inherit the host's
supported color, font, and radius variables with fallbacks. The nested
[indicator](microphone-indicator.md#presentation-and-accessibility) also inherits
its supported color and size variables.

## Ownership and lifecycle

The component does not acquire audio or manage resources in any mode. The
application owns capture, permission and consent decisions, asynchronous source
handoffs, failures, and cleanup. Unmounting removes the view; the capture owner
must stop and dispose its inputs. Multiple-source hosts must be capable of
running each displayed input independently; the Topic Detection demo remains
single-source and does not implement this mode's capture owner.
See [Developer widgets](../../developer-widgets.md) for the shared ownership model.
