# Transcription adapters

A browser transcription adapter accepts mono PCM audio and reports what a
recognizer heard. The application supplies audio, decides which results to
keep, and owns any connection to [transcript ingestion](../../reference/plugins/transcript-ingestion.md).
Keep microphone capture, React subscriptions, and event recording outside
the adapter so the same recognizer can process a live stream or supplied audio.

## Choose who runs the worker

Start with a browser SDK supported by the model provider. Check whether it
can run recognition off the main thread, accept caller-supplied PCM, report
results, and release resources during both loading and recognition. A model
download or a browser demo alone doesn't establish those capabilities.

### SDK-managed worker

Prefer the SDK's worker when its API covers the session lifecycle. The SDK
creates the worker and handles messages. Katakit translates SDK callbacks
into session events and asks the SDK to release resources on cancellation.

The [Vosk adapter](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/src/adapters/vosk/vosk.ts)
uses the community `vosk-browser` SDK. Creating a model starts the SDK's
worker. The first audio chunk supplies the sample rate for the recognizer.
During recognition, cancellation removes the recognizer and terminates the
model. During loading, the SDK's normal termination path doesn't work, so
the adapter accesses the worker directly. Check this case before choosing
an SDK: relying on a private field makes upgrades harder.

### Katakit-managed worker

Use a dedicated worker when Katakit needs to control how the engine loads,
receives PCM, or shuts down. The adapter creates the worker for one session,
forwards commands, and terminates it on startup failure or cancellation.
The worker owns the recognizer and translates its callbacks into messages.

The [Moonshine adapter](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/src/adapters/moonshine/moonshine.ts)
uses Comlink for commands. Its [worker](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/src/adapters/moonshine/moonshine.worker.ts)
loads the provider SDK and marks recognition messages so command replies
never reach application listeners. The SDK still handles audio processing
and decoding. A rejected command and an emitted recognition error are
separate failure paths.

If only model weights and a general inference runtime are available, first
identify who will prepare audio features, maintain state across chunks, and
decode model outputs into text. Moving inference into a worker solves none
of those tasks. Verify the model's expected inputs and outputs against a
known recording before committing to that implementation.

## Implement the session

Use the [TranscriberAdapter contract](../../reference/transcription/transcriber-adapter.md)
for the public API. Keep provider code behind its own `@katakit/transcription/adapters/...`
entry point so importing shared types doesn't load a browser runtime.

1. Give equivalent configurations the same `key`. Include the provider and
   settings that require a new recognizer, such as the model size. Keep
   credentials out of the key. Each `create()` needs independent session state.
2. Resolve `start(signal)` only when the session can accept audio. Report
   download bytes only when the provider supplies them. On failure or abort,
   release partially initialized resources and prevent late callbacks from
   publishing results.
3. Respect the supplied sample rate. Document any resampling or restrictions.
   Distinguish submission from recognition: a chunk can produce no immediate
   output, several results, or a revision to a draft.
4. Describe the provider's events, including what counts as final, the unit
   of text per event, and the timestamp origin. Preserve useful optional
   details in provider-specific types. Don't invent word timings or treat a
   final result as proof that a conversation turn has ended.
5. Document first-use assets, cache behavior, required headers, credentials,
   and the licenses for both SDK and weights. Keep credentials and model
   storage decisions with the application.

## Verify the adapter

Use controlled inputs to test startup failure, cancellation during loading,
ordered submissions, draft revisions, final results, and cleanup. Check that
replacing a session cannot deliver old results to its replacement. Run
`pnpm -F @katakit/transcription test:ci`. For export or asset changes, build
the package and run its `test:package` and `test:runtime` scripts.

In a browser, try a clean profile and a repeat visit. Record the model,
device, browser, download size, and time until the first chunk can be
accepted. Replay the same speech with pauses and check the first draft,
final text, and timestamp boundaries. Cancel during loading and again while
speaking. Confirm the worker exits and a fresh session can start. Report
these observations separately from mocked tests and package checks, which
cannot establish recognition quality or latency.
