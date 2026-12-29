# Working on side-by-side transcription

The [README](README.md) introduces this standalone demo. Use Node.js 24+ and pnpm 11.9.0.

## Run the demo

From an installed Katakit checkout, run `pnpm build:pkgs` and then
`pnpm -F @katakit/demo-side-by-side-transcription dev`. Open the root URL printed by Vite.
The demo has its own entry point, configuration, local controls, and tests.

To run an independent copy:

```sh
npx degit katabase-ai/katakit/examples/demos/side-by-side-transcription side-by-side-transcription
cd side-by-side-transcription
pnpm install
pnpm dev
```

Keep the directory intact when moving it. `pnpm build` creates `dist/`, `pnpm tsc`
checks types, and `pnpm test:ci` runs the tests.

## Compare models

The default pair is Moonshine Small Streaming and Vosk Small US English. Each
selector also offers Moonshine Tiny and Medium Streaming. Choose two different
models and wait for both to load. Two recognizers can use more memory and CPU
than one, especially on a phone.

Choose **Start**, grant microphone access, and say a sentence containing a name
or a number. Watch how the two drafts change and compare the completed turns.
Recognition varies with the speaker and device. **Pause** releases the microphone
and clears both drafts. Each recognizer can still finish a turn from words it
already finalized. Change either model and resume to append to the existing
transcripts. Reload to start fresh.

## Ownership and replay

- `src/App.tsx` mounts the standalone page and imports the theme. `src/SideBySideTranscription.tsx`
  owns the microphone, model selection, worker subscriptions, and the lifetime of the visit.
  Each recognizer reads the same microphone stream at the same sample rate. Both
  must be ready before Start appears. Unmount releases the workers and microphone.
- `src/createComparison.ts` creates two independent transcript inputs for one visit.
  `src/transcriptInput.ts` adapts each recognizer's results to `@katakit/transcript-ingestion`.
  A recording shares one source ID across the two logs. Within a panel, the source
  ID and segment ID identify a final result. Blank or duplicate results are ignored.
- `transcriptionSegmentAdded` records final words and audio times. The pending turn
  collects those words until the recognizer signals a boundary. `conversationTurnAdded`
  records the completed turn with its ID and times. `provisionalTranscriptionSegmentAdded`
  updates the draft, which also clears on a final result or a turn boundary.
  Replacing a model finishes that panel's pending turn. Closing the visit finalizes
  both inputs and rejects late callbacks.
- `src/ComparisonView.tsx` reads each input's projections with `useObservableLatest`
  and renders `TranscriptTurns`. The host supplies model choices and capture state.
  Keep gallery integration outside this package.

The histories live in memory. To restore the two panels, pass both complete typed
histories, including their original event metadata, to `createComparison`:

```ts
const saved = { a: live.a.events$.getAll(), b: live.b.events$.getAll() };
const restored = createComparison(saved);
```

Replay rebuilds turns, drafts, and segment deduplication. It does not choose models,
create replacement IDs, start timers, or open a microphone. Call `restored.close()`
when finished. See [Designing event-sourced applications](https://github.com/katabase-ai/katakit/blob/main/docs/pages/event-sourcing/designing.md).

## Hosting and checks

Use localhost or HTTPS. Vite serves `Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Embedder-Policy: require-corp`. Supply those isolation headers when
hosting the built page and allow the runtime assets to load. Vite bundles the
Moonshine worker and the Vosk SDK. Moonshine loads its SDK from jsDelivr; Vosk
downloads its English model from `ccoreilly.github.io`. Initial downloads need
a network connection. No API key is required.

From a checkout, run `pnpm demos:copy-check side-by-side-transcription` for an
independently installed copy with packed libraries. Run `pnpm gallery:copy-check`
for changes to the gallery. Controlled tests cover audio delivery, permission
retry, independent turns, worker replacement, and replay. Also check in a browser:

- Confirm one permission prompt and two transcripts. Deny permission and retry.
- Pause, change one model with the keyboard, and resume. Check both histories.
- Verify that a failed download prevents capture and that the panels stack on a narrow screen.
- Leave while recording or awaiting permission and check that capture stops.
