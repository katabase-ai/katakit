---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: experimental
---

# AudioCaptureControls

`AudioCaptureControls` from `@katakit/react` combines a
[microphone indicator](microphone-indicator.md) with a button, optional status, and optional
error. The application supplies their state and handles button clicks.

![Inactive microphone indicator beside a Start button and Microphone off status.](/widgets/audio-capture-controls.png)

In the local docs viewer, click Start or Pause to change simulated capture state.
Choose Loading to see a disabled button, or Permission error to see an alert and
retry action. These are fixture states; the preview never requests microphone access.

## Use AudioCaptureControls

This complete example changes presentation state only. In an application, connect
`onToggle` to the capture owner and update the displayed state from its results.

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

The integration layer determines `buttonText`, `status`, and what `onToggle` does during
downloading, permission requests, cancellation, and retries. Set `disabled` while
an operation must not be repeated; it defaults to false. Pass an `error` string to
show an error message, and clear it when the problem is resolved.

`level` defaults to zero and follows the
[indicator's normalization rules](microphone-indicator.md#configuration).

## Presentation and accessibility

`buttonLabel` defaults to the visible `buttonText`; override it when the action
needs a fuller accessible name. The native button supports keyboard activation.
When provided, `status` is announced politely and describes the button. `error` is announced as
an alert when present.

The controls bundle their styles in a shadow root. They inherit the integration layer's
`--color-muted`, `--color-accent`, `--color-accent-deep`, `--color-accent-ink`,
`--color-error`, and `--radius-input` variables, with fallbacks. The nested
[indicator](microphone-indicator.md#presentation-and-accessibility) also inherits
its supported color and size variables.

## Ownership and lifecycle

The component does not acquire audio or manage resources. The application owns
capture, permission and consent decisions, asynchronous failures, and cleanup.
Unmounting removes the view; the capture owner must stop and dispose its input.
See [Developer widgets](../../developer-widgets.md) for the shared ownership model.
