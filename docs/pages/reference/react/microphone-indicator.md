# Microphone indicator

`MicrophoneIndicator` from `@katakit/react` is a passive, styled microphone-status
widget. The application owns microphone capture, permission requests, audio-level
sampling, consent and cleanup. Rendering or unmounting this widget never starts or
stops capture.

```tsx
import { MicrophoneIndicator } from '@katakit/react';

<MicrophoneIndicator active={input.phase === 'running'} level={level} />;
```

Pass a normalized level from 0 to 1. The display clamps out-of-range readings,
ignores non-finite readings, and lifts quiet levels visually with a square-root
response without changing the audio. Inactive state always displays zero.
Use `size="small"` for a compact 32px glyph (the default is 44px).
`activeLabel` and `inactiveLabel` override the accessible names; defaults are
“Microphone listening” and “Microphone off”.

The widget's shadow root isolates its styles. Its colors inherit the host's
`--color-paper-3`, `--color-muted`, `--color-rule`, `--color-rule-2`, and
`--color-accent` variables, with fallbacks. Set `--katakit-microphone-size` on
the widget to override its default dimensions in a particular layout.
