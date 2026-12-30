# ADR: Introduce independent audio processors

**Status: Implemented for review in [#241](https://github.com/katabase-ai/katakit/issues/241).**
Noise suppression is the first use case. A separate decision will cover shortcuts on sources and consumers.

## Context

An application wants to transcribe cleaned speech while recording the microphone
signal for comparison. It should open the microphone once. A second recognizer
should be able to share the cleaned audio without running the model twice.

Today, [`createMicrophoneStream`](../../pkgs/transcription/src/browser/microphone.ts)
requests browser noise suppression and echo cancellation. Each `getStream()` call
subscribes to the same capture. The signal before Katakit processing may therefore
already have been filtered by the browser. A [transcriber](../../pkgs/transcription/src/adapters/adapter.ts)
accepts mono PCM samples and their sample rate, so it can consume audio from either branch.

## Decision

Introduce `AudioProcessor`, a reusable definition of an audio transformation.
`processAudio(source, processors)` applies definitions in order and returns a new
audio source. The caller chooses which consumers receive each source. A processor
produces audio; a recognizer produces information about that audio.

```ts
const mic = await createMicrophoneStream({ noiseSuppression: false });
try {
  const clean = await processAudio(mic, [rnnoise()]);
  try {
    // Application functions subscribe to the same interval of live audio.
    await Promise.all([
      record(mic.getStream(), mic.sampleRate),
      transcribe(clean.getStream(), clean.sampleRate),
    ]);
  } finally {
    await clean.stop();
  }
} finally {
  await mic.stop();
}
```

Here `record` and `transcribe` are application functions that finish at the end
of a recording session. `rnnoise()` runs a local suppressor. For an isolated comparison, supply the same prerecorded PCM to
both branches or verify that capture suppression is disabled.

The React equivalent keeps the microphone controls on `mic`:

```ts
const mic = useMicrophone({ noiseSuppression: false });
const clean = useProcessedAudio(mic, [rnnoise()]);
const transcription = useTranscriber({
  adapter: vosk(),
  input: clean,
  sampleRate: clean.sampleRate,
});
```

While capture is disabled or the processor is loading, `clean` exposes no
stream. This fits the [existing hook's optional input](../../pkgs/transcription/src/react/useTranscriber.ts).
The hook must report processing errors separately from recognition readiness.
An ordinary rerender with equivalent options must preserve model state.

## Processing contract

Keep Web Streams at the source boundary. Give processor authors a Katakit
interface for initialization, frame buffering, and cleanup. See the
[public types](../../pkgs/transcription/src/audio/index.ts) and
[worked example](../../docs/pages/reference/transcription/process-audio.md).
Each processor's key identifies its settings so inline React declarations
can preserve sessions across renders.

- **Isolation and sharing.** Create one session for each position in each pipeline.
  Reusing a definition on two microphones gives each its own model state. Two
  subscribers to `clean` share one run. Treat input buffers as read-only because
  [microphone subscribers share samples](../../pkgs/transcription/src/misc/multicast.ts).
- **Framing.** A microphone chunk may contain less than one model frame or several.
  Process chunks serially. A suppressor can retain incomplete frames and return
  zero or more output chunks. On normal end, flush each stage in order, passing
  its remaining output through all later stages before closing.
- **Ownership.** The pipeline owns its input subscription and sessions. Cancelling
  one output reader leaves other readers active. Stopping the pipeline releases
  its resources once and leaves the microphone available to the recorder.
- **Failure and cancellation.** Reject startup if a model fails to load. Fail active
  readers if processing fails. Never silently substitute the original signal.
  Abort during startup or processing must release partially initialized sessions
  and discard pending output. The React hook owns cancellation on disable or unmount.

## Alternatives and consequences

A dedicated `suppressNoise(source)` operation would be easy to discover. Each new
effect would need conventions for chaining, sharing, and cleanup. A common interface
lets the same application substitute another suppressor or chain effects.

Using `TransformStream` directly would give authors standard stream composition
and cancellation. They would still need conventions for sample rate, model
readiness, and sharing a single inference run. The proposed interface centralizes
those responsibilities at the cost of maintaining a session contract.

## Constraints and evidence

Preserving the source rate and duration keeps the original and processed
branches on the same sample timeline. RNNoise operates on 480-sample frames.
For 44.1 kHz input, convert 441 samples at a time in both directions. Linear
interpolation costs some high-frequency detail. Prefer native 48 kHz capture.

Overflow fails the affected subscription. This keeps gaps visible to a
timestamped recognizer and bounds the backlog independently for each reader.
512 chunks allow about 1.37 seconds at 128 samples per chunk and 48 kHz.
Applications supplying their own sources must honor the requested limit.

The [pipeline tests](../../pkgs/transcription/src/audio/audio.test.ts) cover
irregular chunks, partial frames, isolated and shared sessions, cancellation,
overload, and branch failures. The frame fixture simulates delay only.
The [React integration test](../../pkgs/transcription/src/react/useTranscriber.test.ts)
verifies that a recorder and a recognizer can read different branches.

### Browser smoke test

One headless Chrome run on macOS used the [Vosk speech fixture](https://github.com/alphacep/vosk-api/blob/master/python/example/test.wav)
mixed with [ESC-50 vacuum noise](https://github.com/karolpiczak/ESC-50/blob/master/audio/1-100210-A-36.wav).
The test used a file-backed microphone with Chrome's audio service running
in process. Speech started after 1.5 seconds. The mix used linear gains of
3 for speech and 0.015 for looping noise, with no mix normalization.
Chrome reported suppression off for the shared original and RNNoise capture,
then on for a separate pass over the same file. Echo cancellation remained
requested. Other browser processing, including gain control, was uncontrolled.

RNNoise initialization from the default CDN took 419 ms. At 48 kHz, after
500 and 1,000 output frames, the processed branch trailed the original by
47 and 49 ms of samples respectively. That includes the initial subscription
offset and buffering. It does not measure hardware latency. A separate
44.1 kHz pass through the same WASM build returned all 485,100 input samples.

| Capture                 | Noise interval (0.4–1 s), RMS dBFS | Speech interval (2.5–4 s), RMS dBFS |
| ----------------------- | ---------------------------------: | ----------------------------------: |
| Browser suppression off |                              -38.3 |                               -21.2 |
| RNNoise                 |                             -107.8 |                               -21.6 |
| Browser suppression on  |                              -36.6 |                               -18.6 |

Vosk Small US English 0.15 recognized the first five digits on all branches.
Both suppression paths changed the first word of the final sequence from
“zero” to “cyril”. RNNoise also omitted a token in the already misrecognized
middle phrase. The quieter noise interval did not improve recognition in
this example. The speech interval includes noise, so its level cannot isolate
speech loss. Broader listening and recognition tests are needed before
recommending a default. RNNoise remains opt-in.
