# createMicrophoneStream

Microphone capture and speech recognition are separate.
`createMicrophoneStream()` creates a handle that provides mono
`ReadableStream<Float32Array>` PCM at the `AudioContext` sample rate; it does
not select or load a model. An application can supply another PCM source to a
[transcriber](transcriber-adapter.md).

## Choose an audio input

Create one `AudioInput` for each source you want to start and stop independently.
Construction is idle. `createMicrophoneInput()` accepts optional audio track
constraints, `createTabAudioInput()` opens the browser's display picker on
preparation, and `createFileAudioInput(file)` plays local audio or video. Use a
secure context. Tab audio availability depends on the browser and operating
system. Choose a tab and enable **Share tab audio**. A grant without audio is
released and preparation rejects.

```ts
import { createTabAudioInput } from '@katakit/transcription/browser';

const input = createTabAudioInput();
const unsubscribe = input.subscribe(state => {
  if (state.phase === 'error') console.error(state.error);
});

// Call directly from a click. Start the chooser before awaiting model readiness.
async function listen(modelReady: Promise<void>) {
  try {
    await Promise.all([input.prepare(), modelReady]);
    if (input.state.phase !== 'ready') return; // Stopped while loading.
    const stream = await input.start();
    if (!stream) return;
    // Give each consumer its own reader and the same sample rate.
    return { reader: stream.getStream().getReader(), sampleRate: stream.sampleRate };
  } catch (error) {
    await input.stop();
    throw error;
  }
}

async function leave() {
  unsubscribe();
  await input.dispose();
}
```

When the recognizer is already ready, call `start()` directly in the gesture.
It prepares implicitly. Concurrent starts share one acquisition. `state` holds
the current `AudioInputState`; `subscribe` observes subsequent changes. A
successful run passes through `preparing`, `ready`, `starting`, and `running`.
`current` is the active `AudioStream`. Each `getStream()` delivers mono PCM
from subscription onward. `getLevel()` reads the latest RMS amplitude.

`stop()` cancels pending setup, settles a pending start with `undefined`, and
releases late grants. Active capture goes through `stopping` while queued
samples flush. Keep reading until EOF and drain submitted recognition work
before closing the transcript sink. Await stop before restarting; a shared tab
needs a new grant. Explicit stop returns active capture to `idle`, natural
completion or browser stop-sharing yields `ended`, and failures yield `error`.
`dispose()` is terminal. Each input has its own lifetime; cancelling one
reader releases only that subscription.

`FileAudioInput` plays aloud when its first reader attaches. `position` and
`duration` are in seconds; duration is undefined until metadata is available.
Use `seek(seconds)` to move playback. Stopping preserves position for the next
start, and natural completion rewinds. Supported formats depend on the browser.
Keep input handles transient. Applications combining several inputs can keep
one stable UI identity per input and attribute each recording with a fresh
transcript `sourceId`.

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
