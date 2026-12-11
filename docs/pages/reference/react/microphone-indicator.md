---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: experimental
---

# MicrophoneIndicator

`MicrophoneIndicator` from `@katakit/react` shows microphone activity and input
level. It is a passive display of state supplied by the application.

![Active microphone indicator with a partially filled blue level glyph.](/widgets/microphone-indicator.png)

The preview supplies an active state and a level of `0.36`. In the local docs
viewer, adjust the simulated level, switch activity off, or choose a size.
No microphone is opened.

## Use MicrophoneIndicator

```tsx
import { MicrophoneIndicator } from '@katakit/react';

<MicrophoneIndicator active={true} level={0.36} />;
```

In an application, replace these sample values with capture state and a sampled
audio level. `active` is required; `level` defaults to zero. For an action button
and status text alongside the indicator, use
[`AudioCaptureControls`](audio-capture-controls.md).

## Configuration

Pass a normalized level from 0 to 1. The display clamps out-of-range readings,
ignores non-finite readings, and lifts quiet levels visually with a square-root
response without changing the audio. Inactive state always displays zero.

Choose `size="large"` (56px), `"medium"` (44px), `"small"` (32px), or
`"tiny"` (24px). Omit `size` for the existing 44px default; `size="default"`
remains a supported alias for medium.

## Presentation and accessibility

The indicator has an image role. `activeLabel` and `inactiveLabel` override its
accessible names, which default to “Microphone listening” and “Microphone off”.
It has no button or keyboard action; provide a separate control when the user
needs to start or stop capture.

The widget's shadow root isolates its styles. Its colors inherit the surrounding application's
`--color-paper-3`, `--color-muted`, `--color-rule`, `--color-rule-2`, and
`--color-accent` variables, with fallbacks. Set `--katakit-microphone-size` on
an ancestor to override its default dimensions in a particular layout.

## Ownership and lifecycle

The application owns microphone capture, permission requests, audio-level sampling,
consent, and cleanup. Rendering or unmounting this widget never starts or stops
capture. See [Developer widgets](../../developer-widgets.md) for the shared
ownership model.
