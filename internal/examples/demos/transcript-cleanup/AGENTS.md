# Transcript cleanup example

The [README](README.md) explains the demonstration. Use Node.js 24+ and pnpm
11.9.0. Run `npx degit katabase-ai/katakit/examples/demos/transcript-cleanup
transcript-cleanup`, then `cd transcript-cleanup`, `pnpm install`, and `pnpm dev`.
Inside Katakit, use `pnpm build:pkgs` then
`pnpm -F @katakit/demo-transcript-cleanup dev`. `pnpm build`, `pnpm tsc`, and
`pnpm test:ci` work in an independent copy.

The copy needs no credential for on-device transcription.
For **remote cleanup** in a local standalone copy, set `VITE_CLEANUP_ENDPOINT` and
`VITE_CLEANUP_CREDENTIAL` in ignored `.env.local`. The endpoint must accept
OpenAI-compatible chat completions and browser CORS; the example requests
`z-ai/glm-5.3`. `VITE_` values are visible to the browser: use a personal key only
for local development, never a server secret in a public build. A public host supplies
its own admission and transport via `connect`. The gallery uses its shared remote
model connection; no API key belongs in this demo's source.

In the editable checkout, **Prepare dictation** loads the local recognizer;
**Start** requests microphone permission. The published snapshot uses a
single **Start listening** action with the released capture API. The first
model load needs a download. The Vite configuration sets
COOP/COEP headers locally; production hosting needs HTTPS, document isolation
headers, and the recognizer's worker assets. Audio stays on the device; the
transcript and prompt are sent only when **Run cleanup** is clicked. The result
is not guaranteed to preserve meaning. Prompt selection does not send a request.
Without remote inference, dictation remains available, but no model result appears.

## Ownership and event model

`src/App.tsx` owns standalone microphone capture and its callback listeners. The
gallery supplies shared speech and model admission in its own adapter.
Standalone framing and capture controls use the same local `src/ui/DemoPageWrapper.tsx`
and `src/ui/AudioCaptureControls.tsx` as neighboring demos. The editable files
and `src/standalone.css` link to `internal/examples/shared/`; promotion materializes
them as files in the independent public copy. Its released capture API retains
the earlier local capture widget until the pinned React package includes the
current widget. Prompt choices and source/result panels stay demo-specific.
`src/createCleanupDemo.ts` owns one visit's runtime and abortable, on-demand
request. `src/cleanupPlugin.ts` derives the source and result from the built-in
event log. `src/CleanupDemo.tsx` owns only prompt drafts, disclosure, confirmation,
clipboard feedback, and the view subscription. A visit ends on unmount; clearing
starts a fresh dictation inside that visit. Content is in memory only.

- `segmentCaptured` records finalized text and source-scoped identity. Duplicate
  segments do not add another line. Provisional speech is transient.
- `cleanupAccepted` records the model output, exact instruction, preset, and source-scoped
  segment keys after validating a complete response. The transcript and stale
  indication are projections, not separate writable content.
- `sessionCleared` removes transcript and result from view. Prompt drafts remain
  UI-local.

`events$.getAll()` can seed `createCleanupDemo({ initialEvents })`; imported events
and metadata are validated. Replay restores the accepted result without a model
call, capture restart, or replacement identity. No automatic inference resumes
after replay. Changing input, clearing, source replacement, navigation, or unmount
aborts work and rejects late responses even when a transport ignores abort. The
gallery input owner stops/drains capture before closing the demo runtime. The
standalone microphone hook owns its capture teardown.

## Verification

Run `pnpm -F @katakit/demo-transcript-cleanup test:ci`,
`pnpm -F @katakit/demo-transcript-cleanup tsc`,
`pnpm demos:copy-check transcript-cleanup`,
`pnpm demos:copy-check transcript-cleanup --registry`,
`pnpm gallery:copy-check`, and the root `pnpm check` when changing this feature. Controlled tests exercise prompt
requests, replay, clearing, cancellation, and invalid responses, but
do not measure model quality or live recognition.

Manually dictate and pause, then try each preset and a custom prompt.
Compare the untouched source with model results, change prompts,
cancel a request, clear a dictation, and navigate away during capture and
inference. Also check unavailable inference, microphone denial, narrow screens,
and keyboard controls. Never treat a passing build as evidence of live model
behavior. General event modeling principles are in the
[design guide](https://github.com/katabase-ai/katakit/blob/main/docs/pages/event-sourcing/designing.md).
