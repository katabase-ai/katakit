# createMicrophoneStream

Microphone capture and speech recognition are separate. The microphone
provides a `ReadableStream<Float32Array>` of mono PCM samples at the
`AudioContext` sample rate; it does not select or load a model. An application
can supply a different PCM source to a
[transcriber](transcriber-adapter.md).

## Capture and release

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

For component-owned capture, use [`useMicrophone`](use-microphone.md). To
process audio in React, pass both `stream` and `sampleRate` to
[`useTranscriber`](use-transcriber.md). The application owns permission prompts,
capture controls, and any other audio sources.
