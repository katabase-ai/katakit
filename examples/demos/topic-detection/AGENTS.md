# Working on topic detection

The [README](README.md) introduces the demo. Use Node.js 24+ and pnpm 11.9.0.

## Setup

Copy `examples/demos/topic-detection` from a checkout containing the demo, then run
`pnpm install` and `pnpm dev` in that directory. To work on the editable demo in Katakit,
run `pnpm build:pkgs`, then `pnpm -F @katakit/demo-topic-detection dev`.

For local standalone inference, configure `VITE_TOPIC_ENDPOINT` and
`VITE_TOPIC_CREDENTIAL` in an ignored `.env.local`. The endpoint must accept browser CORS
and OpenAI-compatible chat completions with JSON-schema output. The standalone host selects
`z-ai/glm-5.3`; change the host connection in `src/App.tsx` to use another model. Vite variables
are visible to the browser, so use this credential configuration only locally. Public hosts
should provide a proxy and admission. With no connection, local transcription still works.

Choose an audio source in the **Choose audio source** picker. By default the option click begins capture:

- **Microphone:** grant microphone permission and speak.
- **Uploaded clip:** choose browser-supported audio/video (for example WAV, MP3,
  MP4 or WebM). The clip plays audibly and transcribes at playback speed. Pause/Play continues
  from its position; adapters with `finish()` finalize the last words. File selection stays local.
- **Tab audio:** in desktop Chrome/Edge, select a tab playing spoken audio and
  enable **Share tab audio**. YouTube videos and livestreams work through playback in that tab;
  there is no channel/URL downloader. Cancellation keeps the conversation; sharing without
  audio gives retry guidance. Stop or the browser's stop-sharing action ends capture.

The standalone page starts in **One source** mode. Switch to **Multiple sources** to add
independent microphones, files, or shared browser tabs to one transcript and topic.
Click an **Add audio source** option to add and start it; preview is passive.
Pass `startOnAdd={false}` to `MultipleAudioControls` for idle tiles: a microphone awaits Start, a chosen clip
awaits Play, and a tab reads **Not shared yet** until Start requests sharing.
A cancelled file or auto-start tab chooser adds nothing; cancelling an idle tab's
chooser leaves its tile for retry. Each tile controls only its own input. Ignore
withholds new tab audio without ending the grant; already submitted audio can still
finalize. Remove drains and releases only that input. Switching modes drains the
outgoing inputs first; returning to Multiple sources retains idle file/microphone
tiles, but previously shared tabs require a new grant.

For hosts that pass `startOnSelect={false}`, selection waits for a separate Start click.
Hover and keyboard preview do not start capture. File/tab cancellation keeps the old source.
The gallery handles consent on automatic addition, Start or Play.
Changing sources in One source stops and drains the previous one after a valid chooser result, while preserving the
same transcript and topic. Only one source runs at a time in that mode. The speech model downloads on first
use. Audio stays on-device; finalized text is sent to the configured model. Topic prompts
consider all completed turns, asking for a description of at most seven words or an unknown
result. Oversized requests pause instead of silently discarding earlier conversation.

Confirm freezes the title while transcription continues. Edit and Save confirms your wording;
Cancel leaves the title unchanged. Resume updates reassesses the full conversation. Each
page visit has its own history; reloading starts fresh. Nothing is saved across reloads.

## Organization and ownership

- `src/App.tsx` mounts the standalone page and owns its single and multiple audio inputs and model transport.
  Unmount pauses inference immediately, stops/drains recognition before disposal while final
  callbacks remain attached, then flushes and closes its runtime.
- `src/audio/createAudioInput.ts` owns transient source selection, its recognizer,
  clip position, and cancellable setup. Sources use the same final-segment contract and
  fresh source IDs per capture. Switching drains and disposes the previous recognizer.
- `src/audio/transcriber.ts` adapts the public Moonshine PCM recognizer and browser
  microphone session to this demo's callbacks. It prepares recognition before requesting
  permission. Stop releases capture and drains submitted PCM before awaiting `finish()`
  with listeners attached. Each recording gets a fresh stream while the model stays loaded.
  Transcription 0.3.0 lacks `finish()`: the fallback replaces the worker to prevent
  carryover, but unfinished words may be lost. Moonshine's turn-end signal completes accepted speech after delivery silence.
  Cancelling setup never waits for a browser permission dialog; a late
  microphone grant is released.
- `src/audio/createMultipleAudioInput.ts` owns one input per tile, pending browser
  grants, and independent drain/removal. Final segments from all tiles enter the
  existing runtime with source-scoped IDs. Only a matching recognizer turn-end
  signal (or that input's stop) completes its pending turn. Interim drafts stay transient and
  separately labeled in the view; they do not create a second transcript history.
  Mode switches and unmount drain inputs before closing the shared runtime. The
  standalone multi-source view uses local `MultipleAudioControls` and `SourceInstance`.
  The gallery owns independent recognizers under one conversation lease.
- `src/audio/mediaCapture.ts` owns tab tracks or a local media element, object URL, AudioContext,
  audio nodes and worklet for one capture. Preparation runs in the user gesture (before model
  downloads). Late grants are released after cancellation. Stop pauses media, disconnects input,
  flushes the worklet's final buffer, releases tracks/nodes/URL/context, then recognition drains.
  Clip resume creates a fresh graph at the retained playback position. Video frames are unused.
- `src/audio/AudioControls.tsx` composes a local picker, indicator, and action in standalone mode.
  The gallery supplies its own controls through the view's controls slot.
  The microphone-shaped level indicator works for every source.
  Clip/tab levels come from the captured PCM, using the microphone's RMS scale at roughly ten
  updates per second; pause/stop clears the level. Option activation requests browser
  pickers in the click gesture; the host commits only after a valid choice. Its observable tracks transient setup/playback
  state; replay never reopens a file or sharing dialog.
- `src/ui/SelectField.tsx` opens a single-choice card with a description preview. Hover
  and keyboard navigation change only the preview; activating an option delegates
  capture or addition to the host. The multi-source view leaves its value null so
  every activation adds a new instance. Escape, moving focus outside, and outside clicks dismiss the card. The widget owns its
  temporary preview and positioning listeners.
- `src/ui/SourceInstance.tsx` owns each source's transient action card, accessible
  statuses, and positioning; the audio owner supplies actions and keeps capture independent.
- `src/topic/createTopicDemo.ts` owns one conversation's core runtime, transcript admission,
  source/segment deduplication, and the observable view. Ingestion and topic detection share
  core's built-in log. Its close method cancels remote work and completes
  local combined streams; ingestion shutdown completes any pending accepted turn,
  but does not stop or drain the host microphone.
- `src/topic/plugin.ts` projects accepted titles and confirmations and serializes live requests.
  New speech stays in the transcript during a request and triggers a catch-up assessment.
  Confirm, edit, connection replacement, and close abort requests and reject late responses,
  including transports that ignore abort. A bounded retry policy pauses on failure; subsequent
  speech does not bypass that pause. Terminal allowance errors cannot be retried locally.
- `src/topic/model.ts` owns the prompt, request sizing, boundary validation, and host contract.
- `src/topic/useTopicConnection.ts` owns admission for the mounted view. Listening starts
  admission; stopping retains it so the final drained turn can be assessed. Connection changes
  or unmount abort admission and inference. An expired host session may be readmitted twice.
- `src/topic/TopicDemo.tsx` subscribes to the observable view with `useSyncExternalStore`.
  The edit draft is transient UI state. Model updates never overwrite
  an open draft. `topic.module.css` owns the feature layout and controls.
- `src/ui/TranscriptTurns.tsx` is the same local, plain-props widget pattern as Bingo: newest-first
  numbered turns, times under the text, and provisional speech. It owns no runtime subscription.
  The transcript stays on the right above 640px and stacks below the topic on smaller screens.
  The standalone page/control/theme files are real local copies, synchronized by Katakit's
  contributor tooling. No demo file imports sibling examples or the gallery.

In the gallery, open Meetings → Topic detection. The host prepares its selected
speech model on entry and owns capture, consent, admission, credentials, and allowance.
Add microphones, clips or tabs to the same conversation. Sources start by default.
Pause or remove a source independently. Hiding the gallery
stops all inputs. Leaving closes the conversation after the gallery releases its inputs.

## Events and replay

`events.ts` declares TypeScript `KatakitEvent` types. Transcript input reuses the exported
`TranscriptIngestionEvent` union, with no second transcript history. Source IDs scope segment
IDs; incoming duplicates are ignored, including after replay. Audio times are finite,
nonnegative and ordered. Source changes, long audio gaps, or reset timestamps flush pending
turns before accepting the next segment. The recognizer signals turn completion after
delivery silence; explicit stop also flushes accepted speech.

| Event                     | Accepted fact                                                                |
| ------------------------- | ---------------------------------------------------------------------------- |
| Ingestion events          | Final utterances, completed turns with stable IDs, and recognition drafts    |
| `topicAssessed`           | Validated title or null, plus the number of completed turns it covers        |
| `topicConfirmed`          | The user froze the title identified by its event sequence                    |
| `topicEditedAndConfirmed` | User wording and its source-title sequence, confirmed atomically             |
| `topicUpdatesResumed`     | Automatic updates resumed; the next assessment covers the whole conversation |

Unknown assessments advance coverage while preserving any earlier usable title. Confirmation
rejects a stale title sequence. Manual Save deliberately wins over concurrent model results.
One projection derives title, provenance, confirmation, and processed-turn cursor. Connection,
request status, retries and cancellation are transient resources, not writable content stores.

Pass a complete typed in-memory `runtime.events$.getAll()` history to
`createTopicDemo({ initialEvents })`. No JSON import or persistence format is provided. Replay
restores content, stable IDs, pending text, drafts, and source deduplication without starting
capture, timers, inference, or generating replacement facts. An explicit model connection can
process uncovered completed turns if the topic is unconfirmed. A restored pending turn waits
for live input or an explicit flush. Do not mutate accepted records.

See [Designing event-sourced applications](https://github.com/katabase-ai/katakit/blob/main/docs/pages/event-sourcing/designing.md)
for the shared design rules.

## Hosting and verification

Capture requires a secure, cross-origin-isolated page. Tab audio sharing depends on browser/OS
support and an audio-enabled grant. Clip formats depend on the browser's media decoders;
unsupported/corrupt files report a playback error. Long transcripts can reach the topic request
budget and pause inference; this demo does not silently summarize or truncate them.
Vite bundles the Moonshine worker and serves local isolation headers. The worker
loads the Moonshine SDK from jsDelivr and downloads its model on first use; the
host must allow those requests. Serve document COOP `same-origin` and document
and worker COEP `require-corp` in production.

Run focused tests/types/build, `pnpm check`, and `pnpm demos:copy-check topic-detection`
from Katakit. For gallery changes, run `pnpm gallery:copy-check` and
align the gallery manifest with the demo's runtime dependencies.

Tests use controlled speech/model responses for replay, unknown results, catch-up, stale
responses, edit/confirm/resume, input deduplication, context limits, admission, and cancellation.
They do not establish physical microphone behavior or model quality. Manually check:

- First model download and microphone grant/denial; meaningful speech versus greetings.
- Local clip selection, audible playback, Pause/Play without duplicate words, completion, invalid
  formats, and another file after completion. Test the bundled PCM worklet in a built copy too.
- Browser tab sharing: cancel, missing audio, YouTube playback, switching to the shared tab,
  browser stop-sharing, switching sources, and navigation during picker/download/playback.
- In standalone Multiple sources, add two clips and a tab; check independent Pause/Play,
  Ignore/Resume, Remove, cancellation/retry, interim drafts, mode changes, and exit cleanup.
- Topic evolution, confirm while updating, edit during a request, resume after more speech.
- Stop delivering its last words, pause/resume, repeated visits, and navigation during admission.
- Model errors, retry, exhausted allowance, and desktop/mobile keyboard interactions.

Record live-browser/model observations separately from mocked tests and build checks.
