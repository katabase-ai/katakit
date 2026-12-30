# Working on Word Rush

The [README](README.md) introduces the game. This guide covers running, embedding, and changing
an independent copy. Use Node.js 24+ and pnpm 11.9.0.

## Run independently

Run `npx degit katabase-ai/katakit/examples/demos/word-rush word-rush`, then
`cd word-rush`, `pnpm install`, `pnpm build`, and `pnpm dev`.
The manifest uses registry dependencies; no gallery, sibling demo, or private package is needed.
Within the repository, run `pnpm build:pkgs` and `pnpm -F @katakit/demo-word-rush dev`.

Set the following in an ignored `.env.local` inside the standalone copy:

```text
VITE_WORD_RUSH_DECISION_ENDPOINT=http://localhost:1234/api/alpha/decisions
VITE_WORD_RUSH_DECISION_MODEL=typesafe/jev-1.13
```

The browser-accessible decision endpoint must accept text `state`, named `choice` and
`noul` questions, and return typed `answers`. `VITE_WORD_RUSH_DECISION_CREDENTIAL` sets an
optional bearer credential. Vite variables are visible in the browser: use them only locally. A public host
supplies its own admitted/proxied connection and keeps provider credentials server-side.
Production hosting must serve cross-origin isolation headers and the speech worker assets;
Vite sets the headers locally. Opening the standalone app prepares Moonshine Small Streaming.
Use **Transcription model** between rounds to choose another Moonshine size or Vosk Small
US English. Models download on first use. **Start round** requests microphone access.
Audio stays on the device; finalized text goes to the judge.

## Organization and ownership

`src/App.tsx` mounts the standalone host, provides its transport, and owns capture and cleanup.
`src/WordRushReadiness.tsx` owns cancellable microphone/judge admission and provides a readiness
ticket. `src/WordRushDemo.tsx` uses that ticket to mount a keyed round, then composes capture
draining and the view. The game lives in `src/word-rush/`:

- `session.ts` owns one visit's settings, admitted connection and current round handle. It adapts
  microphone callbacks into source-neutral segments, with source-qualified IDs and audio times.
- `round.ts` constructs one Katakit runtime per round, registering `@katakit/transcript-ingestion`
  before the game. Its producer-facing `ingestTranscriptionSegment` adapter deduplicates segment IDs.
- `transcript.ts` instantiates the shared ingestion plugin and derives `words$` from its finalized
  segments. Each word carries its segment ID, zero-based word index and UTF-16 text offsets;
  these are not per-word audio timestamps. English word segmentation excludes punctuation-only
  segments. Words arrive when the segment finalizes, never from provisional revisions. The
  stream replays recorded segments; live-only consumers can apply core's `skipReplay()`.
- `events.ts` defines typed game facts. `plugin.ts` chooses the challenge, projects the board,
  runs single-flight extraction/judging and owns expiry. Its `[START]` returns request/timer cleanup.
- `WordRushView.tsx` subscribes directly to game and input projections; it shows the setup
  action on the empty board, round controls, clock, score and settings in one toolbar, the
  challenge and feedback in the centered playfield, a compact live transcript below the board,
  and the detailed transcript beside or below the game. `Countdown.tsx` owns
  only the 200ms display clock. Neither mirrors game content in a writable snapshot.

`src/wordRushModel.ts` owns the extraction/judging contract; `src/challenges.json` holds 200
stable challenges across 20 categories and `src/challenges.ts` selects them. Generic buttons and
selects and their CSS live in `src/ui/`; feature styles stay in `src/style.css`, while
the standalone page loads `src/standalone.css` for its global defaults.
The standalone page header and passive microphone indicator are local presentation files;
`App.tsx` uses `renderPage` for the introduction, `renderAction` for capture, and
`renderSettings` for the standalone transcription model picker inside the settings dialog.
The game still owns setup and timing. Gallery hosts
use `renderAction` for the same in-game control, routed through `GalleryCaptureControls`
for the Terms notice.
Behavior tests live in `tests/`. Keep model transport/admission in the host and gallery-only
adapters in `gallery/`, never in the copied demo.

Category and duration are visit-level draft settings, not events. Once both services are ready,
the game selects a challenge. `roundStarted` records its actual prompt/rule/examples, duration,
round ID and deadline, so replay does not depend on a later edit to the challenge library.
Ingestion's `transcriptionSegmentAdded` preserves finalized text, identity, speaker and supplied audio times.
The microphone adapter uses -1 for unavailable timestamps, as ingestion requires numeric values.
Ingestion also records provisional updates and silence-grouped conversation turns. The game judges
individual segments immediately; it does not wait for grouping or judge provisional text.
`judgmentsAccepted` records accepted/rejected decisions, stable note IDs and the processed cursor
together; `answerRemoved` retains exclusions. `roundEndingStarted` freezes play time and
`roundInputSealed` closes speech admission. Judging may finish after input is sealed.

There is no disk storage or serialized history format. Each round gets fresh history; the runtime
stays alive through capture drain, pending judgments and result display. Next round stops the old
runtime; settings and the admitted connection survive. Applying changed settings prepares an
empty board and abandons any pending judgments in the finished round. Terminal allowance failures
survive this boundary. Old runtime methods and late responses cannot write into the new round.

Readiness authorizes a new keyed mount, not continued microphone activity. That mount calls
`session.begin()` once, including under React Strict Mode effect replay. Stopping capture does
not unmount results or cancel pending judgments. The session retains the runtime until replacement
or host-owned drain/close; view cleanup only releases subscriptions. Capture draining observes
the current phase and live changes, never replayed historical finishing phases.

`makeWordRushRound(existingEvents)` reconstructs complete typed in-memory history before `start()`;
`createWordRushRound(existingEvents)` also starts the runtime. Construction and startup are inert with respect to
model calls, IDs and timers. Explicit `round.game.connect(connection)` resumes pending recorded
speech without reopening capture or restarting the deadline. Decode externally serialized history
at the application boundary. Ingestion's normal shutdown can append a conversation turn and its ID
when restored history contains ungrouped segments; this neither rejudges input nor changes the
board. The transcription adapter signals turn boundaries. Ingestion finalizes any pending turn when the runtime stops.
The view reads its `collectedTranscriptionSegments$` and `provisionalTranscriptionSegment$` directly. Judge status remains
transient; the game plugin's `content$` is the board authority. There is no second input plugin or
separate word history. Round admission opens only on a fresh `begin`, stays open during final
capture draining, and closes on `sealInput`. Sealing also clears any unfinished provisional text.

`App` supplies `connect({ signal })` to the application component. It returns a `WordRushConnection`
with `maxBodyBytes` and required
`decisions: { model, maxQuestions, requestDecision }`. Respect both the visit signal and each
request signal. Admission only happens on **Start round**. Jev tags each finalized word
as the beginning of an answer, a continuation, or outside an answer. The app slices
the original transcript at those word offsets, preserving internal punctuation and
normalizing whitespace for the label. It does not guess spelling corrections.
Jev then evaluates eligibility and, where applicable, duplication against the board,
removed labels and earlier proposals. A score requires eligibility at least 0.5 and
duplicate probability below 0.5. The app also checks normalized keys locally. These
thresholds are experimental. Each pass may take several requests (at most 16 questions
per request, subject to host limits). The demo records both accepted and
rejected judgments, but never raw provider responses. Removed labels stay excluded; accepted
results advance the cursor only after validation. Empty extraction skips the second pass.
Requests run one at a time and retain pending speech. Only host-marked transient failures
retry automatically (twice); failed judging otherwise waits for **Retry judging**. Terminal
allowance failures survive new rounds. A new round aborts old work and clears its removal history.

In Katakit DevTools, inspect `judge$` during a delay. `retryWait` shows the stage,
error code, retry number, delay in milliseconds and scheduled retry time (Unix milliseconds).
For example, `session_rate` indicates a session throttle. This transient status clears
when the wait ends or the connection is cancelled and stays out of round history.

The round starts only after microphone and judge setup succeed. Cancel setup must cancel both;
the clock starts only with an accepted round. Stop/expiry ends capture and seals input.
The standalone hooks do not flush the recognizer: only segments finalized before sealing are judged.
A host that supports draining can deliver its remaining finals before `capture.stop()` resolves.
Pending judging can then finish. Unmount aborts requests, cancels
the clock, releases capture, and closes the runtime. A changed connection aborts active work
without silently resuming an old round. Sealing a round's input is a game action;
ending a Katakit instance uses the running instance's `stop()`.

The gallery adapter leases the shared microphone, provides host inference and standard controls,
and keeps its catalogue/requirements in `gallery/`. To embed, create one `createWordRushSession()`
per visit and pass `session`, `capture`, and `connect` to `WordRushDemo`. Capture supplies its
current `state`, `start(signal)`, `stop()` (resolves after final speech drains), `isListening()`
and optional `disabled`. Forward capture callbacks to the session's `ingestSegment`,
`updateProvisional`, `completeTurn` and `flush`; after stop/drain, call `session.close()` once. The component
cancels setup and disconnects requests on unmount, while the capture owner finishes draining.
Hosts may customize `renderAction` and `renderConnection`; gallery consent and layout stay in
that adapter. `App.tsx` mounts the standalone page. The gallery URL is `/demos/word-rush`.

## Verification

Run `pnpm -F @katakit/demo-word-rush tsc`, `pnpm -F @katakit/demo-word-rush test:ci`,
`pnpm demos:copy-check word-rush`, and, for gallery integration changes,
`pnpm -F @katakit/gallery-dev test:ci` and `pnpm gallery:copy-check`. Controlled tests cover
deadlines, untimed play, duplicates, queueing, retries, evidence, Jev refusals, bounded
batches, removals, cancellation, unmount, fresh per-round histories and final capture draining.
The application/host rendering tests run in the gallery's existing DOM test environment;
round/input/model tests are local and run in an independent copy. They do not prove
recognition accuracy or model judgment quality.

Manually start/cancel setup, deny microphone permission, switch engines between a timed and an untimed round,
remove an answer while judging is pending, retry a failed batch, and navigate away during
setup/capture. Check stop/drain behavior, narrow layouts, and keyboard access in a browser
with real microphone/model connections. Report those checks separately from synthetic tests.
