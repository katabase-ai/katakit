# Working on local transcription

The [README](README.md) describes what this example demonstrates. This guide covers
running and modifying an independent copy.

## Setup and commands

Use Node.js 24 or newer and pnpm 11.9.0. To get the example:

```sh
npx degit katabase-ai/katakit/examples/demos/transcription local-transcription
cd local-transcription
```

From the copied directory:

```sh
pnpm install
pnpm dev
```

Open the localhost URL printed by Vite. `pnpm build` creates `dist/`, `pnpm tsc`
checks types, and `pnpm test:ci` runs tests. Keep the whole directory when copying
it again; dependencies and runtime asset setup are declared locally.

The standalone build has two pages: `/` for Transcription and `/side-by-side.html`
for Side-by-side transcription. Both use the same dependencies and application entry.

## Use the demo

The page prepares Moonshine Small Streaming by default. Choose **Start** and
grant microphone access. Live drafts appear as you speak; finalized segments
are grouped into conversation turns. **Transcription model** also offers Moonshine
Tiny and Medium Streaming and Vosk Small US English.

The first use of each model downloads assets from its provider. Audio stays in the
browser. Transcripts are held in memory and cleared on reload. **Pause** releases
the microphone and clears the draft; it does not force the recognizer to finalize
unfinished speech. Already-finalized words remain visible while the silence timer
finishes the turn. Change models between recordings without resetting the transcript.

### Side-by-side transcription

Select two different models. The defaults are Moonshine Small Streaming and Vosk
Small US English. Wait for both models to load, choose **Start**, and say a sentence
with a number or a name. Compare how quickly the drafts change, which words appear,
and where each model ends a turn. Recognition varies with the speaker and device.
Running two workers can take more memory and processing time than running either alone.

Both recognizers subscribe to one microphone stream at the same sample rate. Each
panel owns its own transcript ingestion log, so a draft, final segment, or turn
boundary changes only that panel. **Pause** stops the microphone and clears both
drafts. Changing a model keeps the earlier turns in that panel. Reload to start
a fresh comparison.

## Code organization

- `src/App.tsx` mounts React, loads the standalone styles, and renders the standalone
  transcription component. The app entry mounts the page on load.
- `src/transcription/transcription.tsx` owns the standalone runtime, microphone,
  model selection, and controls. Gallery hosts use the view and runtime modules directly.
- `src/transcription/ComparisonView.tsx` pairs two transcript sessions and places a
  model selector above each transcript. Its host supplies the selection and recording
  state. The panels stack when there is too little space for two readable columns.
- `src/transcription/TranscriptView.tsx` subscribes to runtime state and owns the page framing.
  It passes plain props to the `@katakit/react` Transcript Turns widget. The public
  standalone copy keeps its earlier renderer until its pinned npm version includes the widget.
- `src/transcription/transcriptInput.ts` adapts recognition callbacks to transcript ingestion,
  including source IDs, duplicate filtering, and turn boundaries.
- `src/transcription/createTranscriptionDemo.ts` combines ingestion projections into read-only
  `state$` and exposes typed history. The view reads `state$` with `useObservableLatest`.
- `src/ui/TranscriptionModel.tsx` lists the models, their adapter factories and the picker.
  Changing the model replaces the recognizer while the visit keeps the same runtime.
- `src/ui/` contains local controls, the standalone page header and passive microphone
  display. The latter two are complete local copies shared with other demos; they do not
  own capture or depend on the gallery. Keep domain components outside this directory.
- `src/standalone.css` contains the standalone theme, reset and capture presentation;
  import it only from `src/App.tsx`. `src/ui/controls.tsx` imports its own `controls.css`.
- `src/transcription/transcription.module.css` provides the transcript layout; the widget owns turn styles.
- `tests/` covers typed replay, input admission, shutdown, model selection, transcript integration,
  and React remount/runtime replacement.

## Modification rules

Keep application code, styles, and assets inside this directory and import Katakit
through public package entry points. Keep controls local so a copied application can
change its appearance without adopting a shared UI package.

Transcript content derives from transcript ingestion's logged events. Keep provisional
speech separate from finalized input. The standalone host assigns a source ID per
recording and a segment ID per final delivery. Changing models must not discard existing turns.

`src/transcription/transcription.tsx` passes the stream and sample rate from `useMicrophone()`
to `useTranscriber()` and connects `useTranscriberListeners()` to the transcript runtime.
The gallery owns shared capture and a visit lease instead. `createTranscriptionDemo.close()` stops the
runtime, finalizes any pending turn, completes the view, and ignores late input.
Unmounting the view releases its UI subscription; the host owns microphone shutdown.

## Event model and replay

One session spans recording pauses and model changes. Leaving the page closes the session;
a new visit starts empty. Ingestion's existing event log owns the transcript:

| Event                                  | Accepted fact                                               | Projection                                     |
| -------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------- |
| `transcriptionSegmentAdded`            | Final text, source-scoped ID, and audio times               | Pending turn and accepted segments             |
| `conversationTurnAdded`                | Completed turn with its assigned ID, text, and times        | Completed turns; clears pending text and draft |
| `provisionalTranscriptionSegmentAdded` | Latest recognition draft, including an empty draft on flush | Provisional text, cleared by finalized input   |

These are TypeScript `KatakitEvent` declarations exported by `@katakit/transcript-ingestion`
as `TranscriptionSegmentAddedEvent`, `ConversationTurnAddedEvent`, and `ProvisionalTranscriptionSegmentAddedEvent`
(the `TranscriptIngestionEvent` union). Reuse those types and projections. The demo has no
second event model, writable transcript mirror, or runtime event schemas.

`transcriptInput.ts` trims final text, ignores blank input, and deduplicates the pair of
recording `sourceId` and recognizer-local segment `id`. The encoded pair is the segment ID;
`speaker` retains the source ID on each segment. Both adapters emit `turnEnd` after 1,400 ms
without another final segment. Forward it to `completeTurn()` even while paused. Replacing
the model or stopping the runtime also completes pending input. Different recordings can
share a turn. Missing start time defaults to zero; missing end time defaults to the start.
The turn keeps the first start and greatest end timestamp. The adapter checks segment IDs
and finite, nonnegative, ordered audio times before admission.

History is typed and held in memory. To restore a session from its recorded events:

```ts
import { createTranscriptionDemo } from './src/transcription/createTranscriptionDemo';

const live = createTranscriptionDemo();
live.ingestSegment({ sourceId: 'recording-1', id: 'segment-1', text: 'Hello.' });
live.close();
const saved = live.events$.getAll(); // TranscriptIngestionEvent[], including Date metadata

const restored = createTranscriptionDemo({ initialEvents: saved });
console.log(restored.state$.get().completedTurns[0]?.text); // Hello.
restored.close();
```

Pass a complete `readonly TranscriptIngestionEvent[]`, not a filtered subset. Seed records
and metadata are copied; replay does not revalidate accepted facts. Do not mutate recorded
facts. If adding external storage or JSON input, decode and validate that format at its input
boundary before passing typed events to the runtime.

Replay reconstructs source deduplication, completed turns, pending text, and the last draft
without generating turn IDs, restarting timers, or acquiring a recognizer. Pending text stays
pending until live input advances it or closing the restored runtime finalizes it.
A restored draft describes recognition at capture time, not whether a microphone is now running.

See [Designing event-sourced applications](https://github.com/katabase-ai/katakit/blob/main/docs/pages/event-sourcing/designing.md)
and [Migrate an existing application](https://github.com/katabase-ai/katakit/blob/main/docs/pages/event-sourcing/migration.md)
for the shared design method and a walkthrough starting from mutable state.

## Hosting and verification

Microphone access needs a secure, cross-origin-isolated context. Vite supplies the
headers on localhost. Static hosting must serve `Cross-Origin-Opener-Policy: same-origin`
on the document and `Cross-Origin-Embedder-Policy: require-corp` on the document and
runtime assets. Vite bundles the transcription package's built Moonshine worker.
The worker loads the SDK from jsDelivr and downloads the selected model on first use.
Vosk loads its bundled browser SDK on demand and downloads its English model from
`ccoreilly.github.io` without reporting byte progress.

After changes, run `pnpm tsc`, `pnpm test:ci`, and `pnpm build`. Test deliberately at
behavior boundaries rather than mirroring implementation details. For UI or capture
changes, also check in a browser:

- Start/stop capture, model loading, and denied microphone permission.
- Speak with Moonshine and verify provisional text, completed turns, and retained final text on Pause.
- Switch to Vosk and back between recordings and verify earlier turns remain visible.
- Change models during a download, then verify the picker locks during microphone
  permission and recording. Check that capture ends when leaving the page.
- In the comparison, verify that both panels receive the same speech from one
  permission prompt. Pause, change just one model, and resume. Verify that both
  histories remain visible and that a failed download prevents capture.
- Check narrow layouts and keyboard access.

Builds and synthetic tests do not establish real microphone or recognition behavior.
Report manual checks separately.

From a Katakit checkout, run `pnpm demos:copy-check transcription` and `pnpm gallery:copy-check`
to check clean installs, builds, types, tests, assets, and HTTP isolation against freshly packed
libraries. Add `--registry` to test published versions instead. Replay tests use controlled
text and engine callbacks, not microphone audio or real models.
