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

## Use the demo

Choose Moonshine Tiny, Small (the default), or Medium Streaming, or Whisper Tiny
English. Grant microphone access and speak; finalized segments are grouped into
conversation turns. Moonshine provides provisional text. Whisper processes roughly
ten-second audio chunks, so text appears later and has no live preview.

The first use of each model downloads assets from its provider. Audio stays in the
browser. Transcripts are held in memory and cleared on reload. Stop drains pending
recognition. Final words remain visible while the silence timer finishes the turn. Change models between recordings: the old
model is disposed before its replacement is created, existing turns remain visible,
and each recording gets a distinct source ID.

The timeline plots **Utterances** and **Turns** against the selected recording's audio
clock, explicitly setting its origin to recording zero so the ruler does not move when
the first visible segment changes. Here an utterance is one recognizer segment, not an independently finalized word.
Moonshine's provisional segment appears as plain text in the Utterances lane; revisions
replace that text, including corrections or retractions. Final recognition replaces it
with a duration bar for that segment and preserves selection. Stop clears any remaining
draft. Restored history displays the saved draft without restarting recognition.

A finalized segment creates or extends a pending turn. Pending turns have a Pending
label and an unfilled dashed outline; completion fills the same bar. Select text or a
bar to inspect its full text and interval. Fit, Follow, zoom, and panning use the shared
timeline viewport. The recording selector lets you inspect earlier recordings while
capture continues. If a delivery-time turn spans recordings, each recording plots only
its own segments and portion of that turn; all portions complete with the same event.

The timeline uses recognizer-supplied segment endpoints. It does not use the estimated
word timings from `extractWordsFromSegment`. Draft text is anchored at its segment's
start, with no duration-shaped width. Missing or invalid draft timing stays text-only
in the transcript below. Final input uses the adapter's zero/start defaults when times
are absent; zero-length intervals render as points.

## Code organization

- `src/App.tsx` mounts React, loads the standalone styles, and renders the standalone
  transcription component. The app entry mounts the page on load.
- `src/transcription/transcription.tsx` owns the standalone runtime, microphone,
  model selection, and controls. Gallery hosts use the view and runtime modules directly.
- `src/transcription/TranscriptView.tsx` subscribes to runtime state and owns the page framing.
  It passes plain props to the `@katakit/react` Transcript Turns widget. The public
  standalone copy keeps its earlier renderer until its pinned npm version includes the widget.
- `src/transcription/transcriptInput.ts` adapts recognition callbacks to transcript ingestion,
  including source IDs, duplicate filtering, and turn boundaries.
- `src/transcription/createTranscriptionDemo.ts` combines ingestion projections into read-only
  `state$` and `timeline$` and exposes typed history. Views read these streams with
  `useObservableLatest`.
- `src/transcription/projectTranscriptTimeline.ts` derives recording-scoped segment and
  turn intervals from that log. `TranscriptTimeline.tsx` renders them with the public
  `Timeline` component. The adapter namespaces utterance and turn IDs to keep item IDs
  unique across lanes.
- `src/transcription/models.ts` describes model choices; `src/transcription/createModelSwitcher.ts` serializes
  model disposal and replacement.
- `src/ui/` contains local controls, the standalone page header and passive microphone
  display. The latter two are complete local copies shared with other demos; they do not
  own capture or depend on the gallery. Keep domain components outside this directory.
- `src/standalone.css` contains the standalone theme, reset and capture presentation;
  import it only from `src/App.tsx`. `src/ui/controls.tsx` imports its own `controls.css`.
- `src/transcription/transcription.module.css` is imported by the model picker and transcript view for their local layout; the widget owns turn styles.
- `tests/` covers typed replay, input admission, shutdown, model selection, transcript integration,
  and React remount/runtime replacement.

## Modification rules

Keep application code, styles, and assets inside this directory and import Katakit
through public package entry points. Keep controls local so a copied application can
change its appearance without adopting a shared UI package.

Transcript content derives from transcript ingestion's logged events. Keep provisional
speech separate from finalized input, preserve source/segment IDs, and drain final
recognition results on Stop. Changing models must not discard existing transcript turns.

`src/transcription/transcription.tsx` owns the microphone/model switcher and transcript runtime.
The gallery owns shared capture and a visit lease instead. These hosts stop and drain input,
then close the session when the visit ends. `createTranscriptionDemo.close()` stops the
runtime, finalizes any pending turn, completes the view, and ignores late input.
Unmounting the view releases its UI subscription; the host owns microphone shutdown.

## Event model and replay

One session spans recording pauses and model changes. Leaving the page closes the session;
a new visit starts empty. Ingestion's existing event log owns the transcript:

| Event                                  | Accepted fact                                                                   | Projection                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `transcriptionSegmentAdded`            | Final text, source-scoped ID, and audio times                                   | Pending turn and accepted segments                          |
| `conversationTurnAdded`                | Completed turn with its assigned ID, text, and times                            | Completed turns; clears pending text, preserves later draft |
| `provisionalTranscriptionSegmentAdded` | Latest draft with optional identity/audio endpoints, or an empty draft on flush | Provisional text, replaced by its finalized segment bar     |

These are TypeScript `KatakitEvent` declarations exported by `@katakit/transcript-ingestion`
as `TranscriptionSegmentAddedEvent`, `ConversationTurnAddedEvent`, and `ProvisionalTranscriptionSegmentAddedEvent`
(the `TranscriptIngestionEvent` union). Reuse those types and projections. The demo has no
second event model, writable transcript mirror, or runtime event schemas.

`transcriptInput.ts` trims final text, ignores blank input, and deduplicates the pair of
recording `sourceId` and recognizer-local segment `id`. The encoded pair is the segment ID;
`speaker` retains the source ID on each segment. Turns finish after 1,400 ms without
a delivery or at runtime stop. Segments from different recordings or audio timestamps can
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
runtime assets. The Vite `transcriptionAssetsPlugin` copies installed speech runtime
files into `dist/transcription-assets/`; deploy those assets with the page.

After changes, run `pnpm tsc`, `pnpm test:ci`, and `pnpm build`. Test deliberately at
behavior boundaries rather than mirroring implementation details. For UI or capture
changes, also check in a browser:

- Start/stop capture, model loading, and denied microphone permission.
- Speak with Moonshine and verify provisional text, completed turns, and final text on Stop.
- Verify plain draft text revises in the Utterances lane and becomes its own duration bar
  with selection preserved. Stop clears unfinished text. Check pending turn completion,
  Fit, Follow, zoom, pan, recording selection, and replayed history. Whisper has no draft text.
- Switch to Whisper between recordings; verify delayed results and retained earlier turns.
- Check that model switching is disabled while recording or busy, and that microphone
  capture ends when leaving the page.
- Check narrow layouts and keyboard access.

Builds and synthetic tests do not establish real microphone or recognition behavior.
Report manual checks separately.

From a Katakit checkout, run `pnpm demos:copy-check transcription` and `pnpm gallery:copy-check`
to check clean installs, builds, types, tests, assets, and HTTP isolation against freshly packed
libraries. Add `--registry` to test published versions instead. Replay tests use controlled
text and engine callbacks, not microphone audio or real models.
