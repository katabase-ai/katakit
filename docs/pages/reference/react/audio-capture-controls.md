# AudioCaptureControls

`AudioCaptureControls` from `@katakit/react` combines an audio-level indicator,
a capture action, status, and optional error. Use its microphone mode for a direct
Start action, single-source mode to choose one input (including microphone), or
multiple-sources mode to choose several. The application supplies the state and
owns every input.

![Inactive audio-level indicator, Upload clip selector, Start button, and Audio off status.](/widgets/audio-capture-controls.png)

In the local docs viewer, choose a mode, then click Start or Pause to change
simulated capture state. In the source modes, open the selector to preview options;
choosing an option changes selection, not capture. The selected clip or tab card
offers a simulated Upload file or Choose tab action. Choose Loading or Permission
error to see disabled and alert states, or toggle Disabled. The fixture never
requests audio access or starts capture.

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

Set `mode="single-source"` and supply described `sources`, a controlled `value`,
`sourceLabel`, and `onSourceChange` to select one source before starting capture.
For example, this callback only updates the displayed choice:

```tsx
import { useState } from 'react';
import { AudioCaptureControls } from '@katakit/react';

const sources = [
  { value: 'microphone', label: 'Microphone', description: 'Speak into your microphone.' },
  { value: 'clip', label: 'Upload clip', description: 'Choose a recording from this device.' },
  { value: 'tab', label: 'Tab audio', description: 'Share a browser tab playing speech.' },
] as const;

function SimulatedSourceCapture() {
  const [source, setSource] = useState<(typeof sources)[number]['value']>('clip');
  const [active, setActive] = useState(false);
  return (
    <AudioCaptureControls
      mode="single-source"
      sources={sources}
      sourceLabel="Audio source"
      value={source}
      onSourceChange={next => {
        setActive(false);
        setSource(next);
      }}
      active={active}
      buttonText={active ? 'Pause' : 'Start'}
      status={active ? 'Listening (simulated)' : 'Audio off'}
      onToggle={() => setActive(value => !value)}
    />
  );
}
```

For `mode="multiple-sources"`, pass `values` (a controlled array, initially
`[]` if nothing is selected) and `onSourcesChange` instead of `value` and
`onSourceChange`. The selector stays open when a source is toggled, displays
check marks for selected options, and disables Start until at least one source
is selected. The application must be able to capture the chosen sources
together; the widget does not mix audio streams.

Each source needs a unique string `value`, visible `label`, and `description`.
Microphone can be one of the selectable sources in single-source mode; the direct
microphone mode simply omits the selector.
Single-source `value` and every multiple-sources `values` entry must match an
option; `values` must not repeat a source. Selection callbacks fire only for a deliberate change, not a description
preview or dismissal. In a real application, stop and drain the previous input
before updating the selection; keep the capture action separate. Selecting a
source does not request permission, open a file or tab picker, or accept consent.

Optionally give a source an `action` with a `label`, `onClick`, and optional
`disabled` to put a host-wired button inside its description card. The button is
disabled until that source is selected, and its click closes the card. Use it for
Upload file or Choose tab after the previous source has stopped and drained. The
host must open the file picker or request tab sharing directly in `onClick` to
preserve the browser's user gesture. The outer capture button remains a separate
host-wired control; omit redundant chooser behavior there.

The host determines `buttonText`, `status`, and what `onToggle` does during
downloading, permission requests, cancellation, and retries. Set `disabled` while
an operation must not be repeated; it disables both selection and the action and
defaults to false. Pass an `error` string to show an error message, and clear it
when the problem is resolved.

`level` defaults to zero and follows the
[indicator's normalization rules](microphone-indicator.md#configuration).

## Presentation and accessibility

`buttonLabel` defaults to the visible `buttonText`; override it when the action
needs a fuller accessible name. The native button supports keyboard activation.
`status` is announced politely and describes the button. `error` is announced as
an alert when present.

In source modes, `sourceLabel` names the combobox. Arrow keys, Home/End, and
initial-letter keys preview options; Enter chooses or toggles an option. Escape
or moving focus outside dismisses without changing selection. Option descriptions
are associated with their options for assistive technology; the multiple-sources
list announces that it permits more than one selection.

The controls bundle their styles in a shadow root. They inherit the host's
supported color, font, and radius variables with fallbacks. The nested
[indicator](microphone-indicator.md#presentation-and-accessibility) also inherits
its supported color and size variables.

## Ownership and lifecycle

The component does not acquire audio or manage resources in any mode. The
application owns capture, permission and consent decisions, asynchronous source
handoffs, failures, and cleanup. Unmounting removes the view; the capture owner
must stop and dispose its inputs.
See [Developer widgets](../../developer-widgets.md) for the shared ownership model.
