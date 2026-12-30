# processAudio

Use `processAudio` from `@katakit/transcription/audio` to create a second audio
source from one capture. For example, record the microphone while sending
noise-suppressed samples to a [started recognizer](transcriber-adapter.md).

```ts
import { processAudio, rnnoise } from '@katakit/transcription/audio';
import { createMicrophoneStream } from '@katakit/transcription/browser';
import { vosk } from '@katakit/transcription/adapters/vosk';

// Call from a button click. Speak after "Ready", pausing between phrases.
export async function captureTenSeconds() {
  const mic = await createMicrophoneStream({ noiseSuppression: false });
  const controller = new AbortController();
  try {
    console.log('Browser suppression:', mic.noiseSuppression);
    const session = vosk().create();
    session.emitter.on('segment', word => console.log(word.text));
    const started = await session.start(controller.signal);
    const clean = await processAudio(mic, [rnnoise()]);
    const recording: Float32Array[] = [];
    const timer = setTimeout(() => void mic.stop(), 10_000);
    try {
      console.log('Ready');
      const save = mic.getStream().pipeTo(
        new WritableStream<Float32Array>({
          write(chunk) {
            recording.push(chunk);
          },
        })
      );
      const recognize = clean.getStream().pipeTo(
        new WritableStream<Float32Array>({
          write(chunk) {
            return started.addAudioChunk(chunk, clean.sampleRate);
          },
        })
      );
      await Promise.all([save, recognize]);
      return { recording, sampleRate: mic.sampleRate };
    } finally {
      clearTimeout(timer);
      await clean.stop();
    }
  } finally {
    controller.abort();
    await mic.stop();
  }
}
```

The example retains ten seconds of original PCM in memory and logs live final
words. [Vosk](vosk.md) may still have a partial phrase when recognition stops.
For early cancellation pass `{ signal }` as the third argument to `processAudio`;
aborting it rejects pending reads and discards unfinished frames. To keep the
final samples, stop the microphone and let both streams drain first. Capture
may already include browser processing: `false` requests suppression off,
`mic.noiseSuppression` reports the actual setting when available.

## Sharing and lifecycle

An `AudioSource` supplies `sampleRate` and `getStream()` for mono `Float32Array`
PCM. `processAudio` starts the processors in order. The returned `ProcessedAudio`
subscribes to the input on the first `getStream()` call. Each subsequent call
receives future samples from the same run. Treat buffers as read-only.

Cancelling one reader leaves the others running. The pipeline stays subscribed
even with no readers. Its owner calls `stop()` to release the subscription
and sessions. `stop()` is repeatable and leaves the upstream source running.
`done` resolves on normal end or cancellation. Startup failures reject
`processAudio`; later failures reject `done` and error the output streams.

Each processed reader can queue 512 chunks by default. A reader can request a
smaller limit with `getStream({ maxQueuedChunks: 32 })`. Overflow errors that
reader with `RangeError`. The pipeline requests the same 512-chunk bound on
its microphone subscription: if inference falls behind, the pipeline fails
instead of skipping samples. Custom push sources must implement that bound
themselves. Chunk sizes determine the buffered duration.

## React

```tsx
import { rnnoise } from '@katakit/transcription/audio';
import { vosk } from '@katakit/transcription/adapters/vosk';
import { useMicrophone, useProcessedAudio, useTranscriber } from '@katakit/transcription/react';

function useCleanTranscription() {
  const mic = useMicrophone({ noiseSuppression: false });
  const clean = useProcessedAudio(mic, [rnnoise()]);
  const speech = useTranscriber({ adapter: vosk(), input: clean, sampleRate: clean.sampleRate });
  return { mic, clean, speech };
}
```

Call `mic.enable()` from a user action. `clean.status` progresses from `idle`
to `loading` to `active`, independently of recognizer readiness. Only an active
pipeline supplies a live stream. Normal completion reports `ended`; check
`clean.error` on `error`. Disabling capture or unmounting cancels processing.
Keep the input `getStream` function stable across renders. Processor keys and
order determine whether an equivalent inline array reuses the current sessions.

## RNNoise runtime

`rnnoise()` accepts 48 kHz or 44.1 kHz input. It processes 10 ms blocks at
48 kHz, using linear interpolation for 44.1 kHz and returning the input rate.
Prefer 48 kHz to avoid interpolation. Two frames of model delay precede the
first result. On normal end, the processor pads and drains the last frame,
trimming output to the original sample count. Other rates reject startup.

The browser downloads the [pinned JavaScript module with embedded WASM](https://cdn.jsdelivr.net/npm/@shiguredo/rnnoise-wasm@2025.1.5/dist/rnnoise.js)
on first use. Inference runs locally on the calling thread. Allow the module
origin and WebAssembly compilation in your content security policy. For
self-hosting, set `rnnoise({ moduleUrl })` to an absolute trusted URL serving
the same ES module with a JavaScript MIME type and appropriate CORS headers.
Review the [wrapper license](https://github.com/shiguredo/rnnoise-wasm/blob/2025.1.5/LICENSE)
and [RNNoise redistribution conditions](https://github.com/xiph/rnnoise/blob/70f1d256acd4b34a572f999a05c87bf00b67730d/COPYING)
before redistributing. No weights ship in the Katakit package.

## Implementing a processor

An `AudioProcessor` has a stable `key` identifying its implementation and
configuration. `create()` returns a fresh `AudioProcessorSession` for each use.
`start(sampleRate, signal)` initializes it. Observe the signal during loading
and processing; cancellation can call `dispose()` while work is pending.
`process(chunk)` returns zero or more chunks, synchronously or asynchronously.
Keep the sample rate and duration unchanged. Calls are serial. On normal end,
`flush()` returns buffered samples that pass through all later stages. On every
exit, sessions release resources through `dispose()` in reverse order.
