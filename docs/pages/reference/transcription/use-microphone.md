# useMicrophone

`useMicrophone()` from `@katakit/transcription/react` owns browser microphone
capture from `enable()` until `disable()` or unmount. It returns `enabled`,
`getStream`, `sampleRate`, and `getLevel` along with those controls. `enable()`
requests permission and creates a new capture handle; `disable()` stops capture.
Capture can outlive a transcriber component, or the transcriber can load a
model before capture is enabled.

Repeated `enable()` calls share a pending permission request. Disabling capture
or unmounting while the prompt is open cancels the wait. If the browser later
grants permission, the hook releases that microphone. See
[microphone sessions](create-microphone-stream.md#cancel-a-pending-microphone-request)
for the same behavior outside React.

`useMicrophone({ noiseSuppression: false })` asks the browser to disable its
default suppression on the next `enable()`. Inspect `microphone.noiseSuppression`
for the reported setting before applying [local suppression](process-audio.md).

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
      {/* Pass microphone and microphone.sampleRate to useTranscriber. */}
    </>
  );
}
```

`useMicrophoneLevel(microphone)` polls `getLevel()` about 20 times per second
and returns `undefined` when no level is available. Keep a fast-changing meter
in a small view component rather than rerendering an entire application. A
display-only [MicrophoneIndicator](../react/microphone-indicator.md) can
receive the level without taking ownership of capture.

Pass the hook's return value as `input` and its `sampleRate` to
[`useTranscriber`](use-transcriber.md). The transcriber calls `getStream()`
for its own reader; cancelling that reader leaves capture and other readers
active. `disable()` pauses input without asking the recognizer to finalize
unfinished speech. For direct capture without React, see
[`createMicrophoneStream`](create-microphone-stream.md).
