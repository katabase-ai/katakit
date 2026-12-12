# useMicrophone

`useMicrophone()` from `@katakit/transcription/react` owns a browser microphone
stream from `enable()` until `disable()` or unmount. It returns `enabled`,
`stream`, `sampleRate`, and `getLevel` along with those controls. `enable()`
requests permission and creates a new stream; `disable()` stops capture.
Capture can outlive a transcriber component, or the transcriber can load a
model before capture is enabled.

```tsx
import { useMicrophone, useMicrophoneLevel } from '@katakit/transcription/react';

function MicrophoneButton() {
  const microphone = useMicrophone();
  const level = useMicrophoneLevel(microphone);

  return (
    <>
      <button
        onClick={() => void (microphone.enabled ? microphone.disable() : microphone.enable())}
      >
        {microphone.enabled ? 'Stop microphone' : 'Enable microphone'}
      </button>
      <output>{level === undefined ? 'No level yet' : `Level: ${level}`}</output>
      {/* Pass microphone.stream and microphone.sampleRate to a transcriber. */}
    </>
  );
}
```

`useMicrophoneLevel(microphone)` polls `getLevel()` about 20 times per second
and returns `undefined` when no level is available. Keep a fast-changing meter
in a small view component rather than rerendering an entire application. A
display-only [MicrophoneIndicator](../react/microphone-indicator.md) can
receive the level without taking ownership of capture.

Pass both `stream` and `sampleRate` to [`useTranscriber`](use-transcriber.md).
If that hook owns the stream reader, removing its input cancels the reader and
may also release microphone capture. For direct capture without React, see
[`createMicrophoneStream`](create-microphone-stream.md).
