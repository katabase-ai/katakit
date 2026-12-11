# Structured notes example

The [README](README.md) introduces the feature. Use Node.js 24+ and pnpm 11.9.0.
Run `npx degit katabase-ai/katakit/examples/demos/notes structured-notes`, then
`cd structured-notes`, `pnpm install`, `pnpm build`, and `pnpm dev`.
Within the checkout, run `pnpm build:pkgs` and `pnpm -F @katakit/demo-notes dev`.
Keep the whole directory: the manifest includes `react-markdown`, `ts-pattern`, and `es-toolkit`,
and `pnpm-workspace.yaml` permits the `esbuild` install script.

Configure `VITE_NOTES_ENDPOINT` and `VITE_NOTES_CREDENTIAL` in an ignored `.env.local` for
standalone inference. The endpoint must support browser CORS and OpenAI-compatible chat
completions; the standalone host selects `z-ai/glm-5.3`. Vite variables are visible in the
browser: use them only locally. Public hosts should use a proxy with anonymous admission.
Without both variables, capture and local transcription still work, and the page explains
that notes need a model connection.
Opening the standalone demo prepares Moonshine Small Streaming; **Start** requests microphone permission.
The transcription package provides the built worker, and Vite sets local isolation headers.
Production must supply document COOP `same-origin`, document/worker COEP `require-corp`,
and the assets. Audio stays on-device; finalized text goes to the configured model.

## Organization and ownership

`createNotesDemo.ts` owns one visit's runtime. `NotesDemo.tsx` renders it. `useNotesConnection.ts`
owns admission while the host is listening, retry, and visit cancellation.
`App.tsx` owns standalone capture through `useMicrophone()` and passes its stream and sample rate
to `useTranscriber()`. Recognition listeners forward drafts and timed final segments into one
notes visit. **Pause** releases capture and clears provisional text; **Start** reuses the loaded
model and existing transcript. The gallery supplies its own shared input.
`notesEvents.ts` defines finalized turns, accepted outlines, and clears. `notesPlugin.ts` derives
the outline, processed-turn cursor, and Markdown from that log. `applyNotesResult.ts` validates a
whole model result and copies the accepted outline without mutating recorded events. `notesModel.ts` owns the public
host contract, prompt, schema, and wire sizing.
`src/ui/TranscriptColumn.tsx` subscribes to transcript streams and passes the values to
the shared `TranscriptColumnFrame.tsx` sidebar symlink.
It supplies plain props to the `@katakit/react` Transcript Turns widget. The public
standalone copy keeps its earlier renderer until its pinned npm version includes the widget.
The feature's `style.css` owns the
surrounding notes/transcript layout.
`App.tsx` also mounts the standalone view with its local transport. `NotesDemo.tsx` imports the feature CSS. Tests live in
`tests/`. The feature CSS stays scoped so embedding does not import standalone defaults.
`App.tsx` imports the standalone-only theme and renders the local page header
and capture feedback above the feature view. These UI files are copied with this example
and never import the gallery.

Keep model transport and admission in the host. The host returns the chat-completions response
body; `notesModel.ts` reads and validates it so every host reports the same failures.
The example stays independently copyable with
its own manifest and no sibling demo or private website imports. Gallery adapters live in the gallery.

Record IDs and cursors with accepted outlines. Replay restores content without generating IDs or
calling a model. Keep connection, retry, and cancellation state outside the log. The numbered
transcript shows completed turns for the visit; inference retains all finalized turns. Hosts place
model controls and errors through `renderModelControls`; the Markdown output contains only notes.

Retain all pending finalized turns across single-flight requests. Advance the cursor only after
validated output. Rewords replace existing note text; they never rewrite the transcript.
Clear and unmount must invalidate late results. Clearing an outline does not restore exhausted
allowance. New turns must not resume a paused failure or restart admission.
Inference follows capture: there is no separate notes control. `listening` admits a connection;
stopping/restarting capture reuses it. A changed connect function aborts admission and remote work
without clearing content, then reconnects if still listening. Failed admission and failed requests retry
twice on their own; a new listening start retries once more. Never fail a whole response for a
misused note ID: apply the rest (see `applyNotesResult.ts`).

## Event model

The complete outline in `notesUpdated` is an accepted model result, not a second writable
store. Recording the result with its IDs and cursor lets the
[projection](src/notesPlugin.ts) restore exactly what was accepted without rerunning a prompt
or generating replacement IDs. Markdown is calculated from that outline rather than logged
separately. The cursor says which turns the accepted result covers, so coalescing request
triggers does not discard turns that arrive during a request.

Clear remains part of the same visit: `notesCleared` removes the outline while retaining the
transcript and moving the cursor past existing turns. This differs from Bingo's new-runtime
boundary for each round. Both follow their domain's carry-over requirements. See
[Designing event-sourced applications](https://github.com/katabase-ai/katakit/blob/main/docs/pages/event-sourcing/designing.md)
for the shared principles, or
[Migrate an existing application](https://github.com/katabase-ai/katakit/blob/main/docs/pages/event-sourcing/migration.md)
to move from mutable state to this pattern.

## Embedding and model admission

Use `src/App.tsx` as the standalone entry. To embed notes in another host, render `NotesDemo`
with the host's runtime, listening state, and a stable `connect` callback returning
`{ model, maxBodyBytes, maxOutputTokens, requestCompletion({ body, signal }) }`.
Respect the visit signal from `connect({ signal })` and the request's signal; return the parsed
chat-completions response. The application parses and validates that response. `connect` runs
when listening begins, not during page load or microphone permission. A changed callback aborts
admission and inference without clearing content, then reconnects if still listening.

A failed admission or request retries twice on its own. Pausing and resuming listening gives an
exhausted transient failure another attempt; a terminal allowance failure must not be retried
or cleared. `NotesRequestError` policies can set retry limit and delay, restart admission, or
mark failures terminal. Only context-limit failures are clearable. Hosts may receive
`reportFailure` for transport/validation diagnostics; never log transcript or generated text.
The example reports malformed, truncated, unfinished, non-JSON, invalid-schema, and invalid
target results with policy codes. Unknown rewords are dropped, misplaced details join siblings,
and additions under unknown IDs become top-level notes rather than rejecting an entire result.
A validated result may legitimately add no visible notes.

`createNotesDemo({ initialEvents })` restores an ordered history from
`runtime.events$.getAll()`, including metadata. JSON timestamps are converted back to `Date`
after validation. Accepted outlines include stable IDs and the processed-turn cursor;
`notesCleared` records the cursor without rerunning inference. A connected session can process
turns remaining after the recorded cursor. The history remains in memory for one visit.
Completed turns remain in the numbered transcript for the visit and are available to inference
and replay. Requests include the outline, pending turns, and up to six preceding context turns.
Oversized input pauses instead of dropping content. Unmount aborts admission and requests
immediately. Standalone unmount closes the notes visit and releases capture and recognition
through their hooks. Pausing does not force the recognizer to finalize an unfinished phrase.
The gallery owns its capture drain and can retain its ready recognizer across routes.

The gallery adapter provides shared capture, host admission, errors, model controls, and usage
meter via `renderModelControls`; it stays in `gallery/`. A public gallery without inference
still demonstrates transcription. Keep host credentials and provider transport out of the
copyable feature and out of the Markdown output.

## Verification

Run `pnpm -F @katakit/demo-notes test:ci`, `pnpm -F @katakit/demo-notes tsc`,
`pnpm demos:copy-check notes`, and, when gallery consumption changes,
`pnpm gallery:copy-check`. Verify standalone builds and assets outside the workspace.
Controlled tests do not establish recognition quality, spelling correction, model latency,
or microphone compatibility.

Manually capture speech, correct a previously misheard name, pause/resume listening,
exercise admission and request failures, clear notes, and leave while a request or microphone
permission is pending. Check that late results cannot revive cleared notes, old transcript
does not flash on replay, and capture stops on exit. Report browser/model observations
separately from synthetic tests.
