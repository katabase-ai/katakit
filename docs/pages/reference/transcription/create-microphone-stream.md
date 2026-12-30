# createMicrophoneStream

Microphone capture and speech recognition are separate.
`createMicrophoneStream()` creates a handle that provides mono
`ReadableStream<Float32Array>` PCM at the `AudioContext` sample rate; it does
not select or load a model. An application can supply another PCM source to a
[transcriber](transcriber-adapter.md).

Browser noise suppression is requested by default. To try [local suppression](process-audio.md),
call `createMicrophoneStream({ noiseSuppression: false })`. The handle's
`noiseSuppression` reports the browser setting at capture time, or `undefined`
when unavailable. Echo cancellation stays requested.

Pass `sampleRate: 48000` to request a 48 kHz audio context for an aligned
comparison. The browser resamples the input and can reject unsupported rates.
Omit this option to use the device's default context rate.

## Capture and release

```ts
import { createMicrophoneStream } from '@katakit/transcription/browser';

// Call from a user action, where requesting microphone permission is appropriate.
const microphone = await createMicrophoneStream();
const { sampleRate } = microphone;
const stream = microphone.getStream();
// Pass stream and sampleRate to the consumer that reads the audio.
const level = microphone.getLevel(); // Current RMS amplitude, independent of the reader.

// When capture ends:
await microphone.stop();
```

Creating the handle resumes an audio context and requests microphone access.
Call `getStream()` once per consumer; each receives its own stream. Cancelling
one reader removes only that consumer, leaving capture and other readers
active. `stop()` releases the microphone and closes all streams, whose readers
can still consume queued samples. Handle permission and browser API failures
at the call site. Stopping capture does not stop the recognizer.

For component-owned capture, use [`useMicrophone`](use-microphone.md). In
React, pass a handle with `getStream` and its `sampleRate` to
[`useTranscriber`](use-transcriber.md). The application owns permission
prompts, capture controls, and any other audio sources.

## Cancel a pending microphone request

Use `createMicrophoneSession()` from `@katakit/transcription/browser` when a
page can close or switch recordings while the permission dialog is still open.
Create one session per capture owner. Creating it does not request permission.

```ts
import { createMicrophoneSession } from '@katakit/transcription/browser';

const microphone = createMicrophoneSession();

async function start() {
  const stream = await microphone.enable();
  if (!stream || stream !== microphone.current) return;
  // Connect stream.getStream() and stream.sampleRate to the recognizer.
}

async function leave() {
  await microphone.disable();
}
```

Concurrent calls to `enable()` share a request. `opening` is true while
waiting, and `current` holds the active stream. Permission errors reject
`enable()`. Disabling while waiting resolves it with `undefined`. The browser
can keep showing the prompt; a late grant is stopped without replacing a newer
stream. For active capture, `disable()` waits for the handle to stop before
another recording can open.
