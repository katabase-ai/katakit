# Microphone input

Microphone capture and speech recognition are separate. The microphone
provides a `ReadableStream<Float32Array>` of mono PCM samples at the
`AudioContext` sample rate; it does not select or load a model. An application
can supply a different PCM source to the same
[transcriber](transcribers.md).

## Capture without React

```ts
import { createMicrophoneStream } from '@katakit/transcription/browser';

// Call from a user action, where requesting microphone permission is appropriate.
const microphone = await createMicrophoneStream();
const { stream, sampleRate } = microphone;
// Pass stream and sampleRate to the consumer that reads the audio.
const level = microphone.getLevel(); // Current RMS amplitude, independent of the reader.

// When capture ends:
await microphone.stop();
```

Creating the stream resumes an audio context and requests microphone access.
`stop()` closes the stream and releases capture; cancelling the stream's reader
also releases the microphone. Handle permission and browser API failures at the
call site. Do not create a second reader for the same stream while a transcriber
owns its reader.

## Capture in React

`useMicrophone()` returns `enable`, `disable`, `enabled`, `stream`, `sampleRate`,
and `getLevel`. `enable()` creates a new capture stream and requests permission;
`disable()` stops it. The hook also stops its current capture on unmount. An
enabled microphone can outlive a transcriber component, or the transcriber can
be mounted with no audio input yet.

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
display-only [microphone indicator](../react/microphone-indicator.md) can receive
the level without taking ownership of capture.

To process audio, pass both the stream and its sample rate to
[`useTranscriber`](transcribers.md#react-ownership). The application owns
permission prompts, capture controls, and any other audio sources.
