# AudioSourcePicker

`AudioSourcePicker` from `@katakit/react` shows one selected audio source and a list
of described alternatives. Use it when an application offers a choice of inputs;
the application owns the selected value and the source handoff.

![Audio source picker with Microphone selected.](/widgets/audio-source-picker.png)

In the local docs viewer, open the picker and hover or use arrow keys to preview
the descriptions for microphone, clip, and tab audio. Choose an option to change
the selected value, or dismiss the list to leave it unchanged. Toggle Disabled to
see the unavailable state. These are fixture options; the preview never opens a
device, file, or tab picker or starts capture.

## Use AudioSourcePicker

This example changes the selected label only. In an application, stop and drain
the previous input before updating the selected source; offer a separate action
to start the new input.

```tsx
import { useState } from 'react';
import { AudioSourcePicker } from '@katakit/react';

const sources = [
  { value: 'microphone', label: 'Microphone', description: 'Speak into your microphone.' },
  { value: 'clip', label: 'Upload clip', description: 'Choose a recording from this device.' },
  { value: 'tab', label: 'Tab audio', description: 'Share a browser tab playing speech.' },
] as const;

function SimulatedSourceSelection() {
  const [source, setSource] = useState<(typeof sources)[number]['value']>('microphone');

  return (
    <AudioSourcePicker
      label="Audio source"
      options={sources}
      value={source}
      onChange={setSource}
    />
  );
}
```

## Configuration

Provide at least one option with a unique string `value`, visible `label`, and
`description`. The controlled `value` must match an option. `onChange` fires only
when a _different_ option is chosen; preview and dismissal do not change the value.
Set `disabled` while an asynchronous source handoff is in progress; it defaults to
false. The application updates `value` when the handoff is complete.

## Presentation and accessibility

`label` supplies the trigger's accessible name. The trigger is a combobox: arrow
keys, Home/End, and initial-letter keys preview options; Enter chooses one.
Escape, focus outside, and clicking elsewhere dismiss without choosing. Each
option's description is associated with it for assistive technology.

The widget bundles its styles in a shadow root. It inherits supported host color,
font, and radius variables with fallbacks. `className` styles the outer host (for
example, its width), not the internal controls.

## Ownership and lifecycle

Mounting the picker does not open a file or tab chooser, request permission,
start capture, or accept consent. The application owns those actions and must stop
and dispose its input when appropriate; unmounting the view does not stop capture.
Use it beside [AudioCaptureControls](audio-capture-controls.md) when an application
needs both selection and a capture action. Neither widget owns the other's lifecycle.
See [Developer widgets](../../developer-widgets.md) for the shared ownership model.
