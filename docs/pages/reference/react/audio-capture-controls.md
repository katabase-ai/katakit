# Audio capture controls

`AudioCaptureControls` from `@katakit/react` composes the passive
[microphone indicator](microphone-indicator.md) with a button, status and optional
error. Its props are plain presentation data. It does not request microphone
permission, start or stop capture, accept consent, subscribe to audio, or clean up
resources. The host must handle all of those decisions and operations.

```tsx
import { AudioCaptureControls } from '@katakit/react';

<AudioCaptureControls
  active={listening}
  level={level}
  buttonText={listening ? 'Pause' : 'Start'}
  buttonLabel={listening ? 'Pause listening' : 'Start listening'}
  status={listening ? 'Listening locally' : 'Microphone off'}
  disabled={transitioning}
  error={error?.message}
  onToggle={() => void (listening ? stop() : start())}
/>;
```

The host determines button text and behavior during downloading, permission
requests, cancellation and retries. `buttonLabel` defaults to visible `buttonText`;
`status` is announced politely and describes the button. `error` is announced as
an alert when present. The button and styles live in an isolated shadow root;
color tokens are inherited from the host with fallbacks.
