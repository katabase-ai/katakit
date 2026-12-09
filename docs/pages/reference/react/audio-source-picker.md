# AudioSourcePicker

`AudioSourcePicker` from `@katakit/react` lets someone choose one audio source from a
described list. Hover and keyboard navigation preview an option; only choosing it calls
`onChange`. The selected value is controlled by the application. The picker never opens a
file or tab picker, requests permission, starts capture, or accepts consent.

```tsx
import { AudioSourcePicker } from '@katakit/react';

const sources = [
  { value: 'microphone', label: 'Microphone', description: 'Speak into your microphone.' },
  { value: 'clip', label: 'Upload clip', description: 'Choose a recording from this device.' },
  { value: 'tab', label: 'Tab audio', description: 'Share a browser tab playing speech.' },
] as const;

<AudioSourcePicker
  label="Audio source"
  options={sources}
  value={source}
  disabled={switching}
  onChange={next => {
    // The application decides how to stop and drain the previous source.
    void switchSource(next);
  }}
/>;
```

Provide at least one option with a unique string `value`, visible `label`, and
`description`. The controlled `value` must match an option. `onChange` fires once when
a _different_ option is chosen; preview and dismissal leave capture unchanged. Disable
the picker while an asynchronous source handoff is in progress. The application owns
the handoff and keeps any capture action separate from selection.

The trigger is a labeled combobox. Arrow keys, Home/End, and initial-letter keys preview
options; Enter commits. Escape, focus outside, and clicking elsewhere dismiss without
changing the selection. The option description is associated with each option for
assistive technology. The widget uses an isolated shadow root and inherits supported
host color, font, and radius variables, with fallbacks. `className` styles the outer
host (for instance its width), not the internal controls.

Use it beside [AudioCaptureControls](audio-capture-controls.md) when an application
needs both source selection and an action; neither widget owns the other's lifecycle.
