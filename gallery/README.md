# Demo gallery

In a workspace checkout, `/demos/noise-suppression` is available during
development and in PR previews. Its audio-only lease uses the shared source
picker and tab capture without loading recognition. The adapter lives under
`preview/` until a published transcription package and standalone demo
snapshot include the processor API. Production and copies use `src/hostDemos.ts`.

`gallery/` is the repository's gallery host, separate from the feature demos under
`examples/demos/`. The local development server and hosted PR previews use editable demos from
`internal/examples/demos/`; normal builds and gallery copies compose public demo
source. It supplies shared host behavior.

For why the gallery composes standalone demos, see [Gallery](../docs/pages/contributing/gallery.md).
For adding or updating demos, follow the [shared gallery contributor guidance](shared/AGENTS.md)
for catalogue, adapter, and runtime contracts, and the copyable demo standards in
[examples/demos/AGENTS.md](../examples/demos/AGENTS.md).

## Prepare an independent copy

From an installed Katakit checkout, run:

```sh
pnpm examples:copy gallery /tmp/my-gallery
cd /tmp/my-gallery
pnpm install
pnpm build
pnpm preview
```

The gallery copy includes demo sources under `sources/` and shared CSS under `styles/`.
Run `pnpm gallery:copy-check` from the repository root to verify an independently
installed gallery copy against its pinned npm packages; this does not test live
microphone or model behavior.

This is the local TanStack Start host for the React demo gallery. It runs without the private
website, account credentials, or a model-provider key. Install dependencies from the Katakit root:

```sh
pnpm install --frozen-lockfile
pnpm build:pkgs
pnpm -F @katakit/gallery dev
```

Open <http://127.0.0.1:4347>. Welcome is `/`. Browse excerpts, official watch
links and research collections at `/sample-data`. React demos are at `/demos/transcription`,
`/demos/side-by-side-transcription`, `/demos/bingo`, `/demos/notes`, `/demos/list-extraction`, `/demos/topic-detection`, `/demos/color-clash`, and
`/demos/word-rush`. Color Clash uses local transcription
and its Play button starts capture and a timed round; it needs no inference connection. Notes
transcription runs locally; generating notes requires
a host-supplied model connection. Developer mode can instead use your own OpenRouter key. Extension setup pages are outside this catalogue. Direct links and unknown-demo
responses are handled by Start. Browser-only demo modules mount after hydration, not during SSR.

### Hosting Sample data

The gallery navigation lists demos. For a direct preview route, mount
`GalleryResources` as `resourcesPage` on `Gallery`. Pass the matching
`shared/resources/catalog.generated.json` as `catalog`. The snapshot travels
with a gallery copy. Browsing requires no recording, model or microphone.

`GalleryResources` accepts optional `destinations`. Supply `compatibleDemos(sample)`
with the IDs and titles of hosted demos that support that published media.
`onSelect(demoId, sampleId)` navigates to the selected demo; leave consent
and starting recognition to the destination. The local gallery host omits
`destinations`. Preview uses a separate media element and never selects a demo.

The [Side-by-side transcription demo](../examples/demos/side-by-side-transcription/README.md) is at
`/demos/side-by-side-transcription`. Start once to send the same audio to
two local recognizers. Model A follows the gallery selection. Model B starts with
Vosk (Moonshine Small if A is Vosk) and belongs to the visit. Pause to change either
model. Each panel keeps its own drafts and turns. Leaving the demo stops capture,
closes both transcripts, and releases the second worker.

Open **Katakit devtools** in the lower-right corner of any demo to inspect its
observable deliveries. Each demo visit starts a fresh timeline. It is available
in production and stays active when switching between Developer mode and Public preview.
The independent gallery copy still uses pinned public demo snapshots; Bingo's updated
layout reaches it when those sources are promoted after release.

`shared/ColorClashGalleryDemo.tsx` adapts the existing game to the shared speech owner and runtime
lease. The game directory is unchanged. Navigation stops/drains capture and releases the game,
while the loaded speech model remains ready for the next demo. Named `colorClashGalleryDemo`
is available from `shared/galleryDemos.tsx`; embedding hosts with an explicit selection must add
that entry when adopting this source revision. This does not remove the website's homepage embed.

`listExtractionGalleryDemo` adds selective extraction. Configure one or more
lists, use shared Start/Pause listening, then choose **Extract lists** to send the complete
finalized transcript to the selected model. Audio remains local. The demo supports source excerpts,
quote mode, item corrections/removal/undo, Markdown copying, and a labeled offline sample.
Capture and setup changes never start model work. Its numbered Transcript column matches the
other speech demos, and **Use my own dictation** exits the sample without starting capture.
The header's **Get the code** panel copies its standalone example from public `main`. See [the copyable example](../examples/demos/list-extraction/README.md).
Its sources are included in the gallery copy workflow. Hosts that select demos explicitly
can include List Extraction in their selection.

The [Word rush game](../examples/demos/word-rush/README.md) uses the shared microphone with a sticky
note board, 200 challenges, and 30s, 1min (default), 2min, or unlimited rounds.
Challenges stay hidden and the clock stays stopped while **Start round** prepares the shared
microphone and judge. **Cancel setup** cancels preparation; **End round** stops and drains capture.
This single action uses the standard gallery header slot, and the header/data-handling badge
come from gallery metadata. Rounds require microphone input and an inference connection.
Developer builds use Configure models
for inference settings; managed hosts use the existing `connectModel` contract. The editable
Word rush demo uses the `decisions` transport for both Jev word tagging (`choice`) and
eligibility and duplicate checks (`noul`). The promoted snapshot still uses chat for extraction.
The reference preview host discovers that capability from the deployed proxy's config and uses
`/api/alpha/decisions` with the same verified session, allowance, and cancellation as chat.
OpenRouter BYOK supplies pinned `typesafe/jev-1.13`; custom chat endpoints do not implicitly
enable decisions or send their keys to OpenRouter. Chat-only hosts continue supporting other
text-generation demos; Word rush reports the missing Jev connection before revealing a challenge.
Changing the
inference source or preview mode aborts judging and ends the current round while retaining its
board. The next explicit Start prepares the new connection. **Get the code** offers a copy from public `main`
of the standalone example. The named
`wordRushGalleryDemo` export is available to embedding hosts; standalone gallery copies carry
the game's source and challenge library.

## Local inference from an environment variable

The local Vite dev/preview server can use a server-side OpenRouter key. Put it in
`gallery/.env.local` (ignored by Git), or export it in the shell that starts Vite:

```dotenv
OPENROUTER_API_KEY=your-key
# Optional; these are the defaults:
OPENROUTER_MODEL=z-ai/glm-5.3
OPENROUTER_ENDPOINT=https://openrouter.ai/api/v1/chat/completions
```

Use Developer mode and restart the local server after setting the key. Configure models shows
**Server environment** as the host connection. It is selected by default; if a browser key was
previously selected, choose Server environment and Save. No provider request runs until a demo's
explicit model action: **Extract lists** for list extraction, or **Start listening** for live notes.

The browser receives only availability, model, and request limits. Completion requests go through
the local server; the server adds the credential. The key is never a `VITE_` variable, client asset,
or local-storage value. The endpoint accepts only loopback, same-origin requests and bounds request
size, generation, and duration. Cancellation aborts upstream work; provider errors are sanitized.
No free allowance is invented. Browser-key configuration remains a separate optional connection.

This middleware exists only in local Vite dev/preview, not the deployed Worker. Normal public mode
and Public preview ignore the env connection. To use an optimized developer build locally:

```sh
VITE_GALLERY_DEV_MODE=true pnpm -F @katakit/gallery build
# Set the key in .env.local or the environment of this command:
pnpm -F @katakit/gallery preview
```

Runtime env values do not require rebuilding; the artifact must already have developer mode
enabled. A normal public build does not gain developer access by setting env variables when
serving it. The env example is copyable; `.env.local` and credentials are excluded from copies.

## Build and inspect

```sh
pnpm build:pkgs
pnpm --filter @katakit/gallery build
pnpm --filter @katakit/gallery tsc
pnpm --filter @katakit/gallery preview
```

Open <http://127.0.0.1:4348>. The `preview` command serves the last built artifact using the local
Workers runtime; it does not select the gallery mode. A normal build is public. No Cloudflare
login or credentials are needed for local development or serving a local build.
Build libraries explicitly before the gallery: dependency filters can omit local packages
while the examples' registry pins lag behind local versions.
The gallery build itself does not rebuild shared assets while sibling apps may be copying them.

The `pnpm-workspace.yaml` build allowance for `workerd` installs the local runtime binary.

Both dev and built responses set COOP `same-origin` and COEP `require-corp`. These apply to the
first document, including the directory. Vite bundles the Moonshine worker and Vosk SDK
under `dist/client/assets/`. Serve both as JavaScript and allow the Moonshine worker to load
its SDK from jsDelivr. Opening a speech demo prepares the selected model, including both
models in Side-by-side. Word rush waits for a configured judge connection. Welcome and
List extraction wait for a microphone action. Developer settings also offers Download model.
Only an explicit microphone action can request permission; audio stays local.

## Reuse from another host

`shared/galleryDemoDetails.ts` is the eligible React catalogue, including stable IDs, names,
descriptions, source paths, `requiredCapabilities`, descriptive tags, and lazy loaders.
`shared/galleryDemos.tsx` derives lazy components generically from those entries.
Named exports remain available for hosts that select individual demos; the aggregate list
follows catalogue order. Hosts adopting this source revision use `requiredCapabilities`
instead of reading `capabilities` or `dataHandling` from entries. Use
`requiresGalleryCapability` for requirement checks and `galleryDataHandling` for derived
privacy presentation. `tags` describe demos and do not control inference or publication.
The catalogue is a manually maintained, typed build input. Update requirements when the
demo's data flow changes. `Gallery` uses those facts for its upper-right On-device or
Cloud-assisted badge and two-row privacy popover. These describe the demo's behavior, not
connection readiness or current network activity. No source scanning or runtime probing is used.

The popover uses Lucide shields and opens on hover, keyboard focus, or a tap. Escape or an
outside interaction dismisses it; keyboard users can reach the privacy link without closing
the panel. Its right-aligned policy link uses the host's `privacyUrl` and opens separately.
Hosts may supply `cloudPrivacyDescription` for a verified managed-service promise, for example
“Transcribed text is processed on secure servers.” The default only describes cloud processing;
the reference host describes its managed proxy only on CI preview deployments. Local server-env
connections use the neutral default description. Developer key connections
always use neutral configured-service wording, ignoring any host promise. The gallery does not
verify endpoint security, retention, or model-provider policies.

Entries with their own example directory also declare `copyDirectory`. `Gallery` gives those demos
a **Get the code** control beside the data-handling badge: a **View the source code for this example** link, an `npx degit`
command that copies the example directory and starts it, and a prompt that asks a coding agent to do the same. For demos with the
`remoteModel` capability its panel says the copy needs your own model API key. The source link,
copy command, and agent prompt point to public `main`, which may be newer than the demo running
on a host pinned to a Katakit commit. The panel supplies the source link. Copying reports
`runLocallyCopied` with which text was copied.

A host can select metadata and render `shared/Gallery.tsx` without importing recognizers or this
app's bootstrap. Import `shared/gallery.css` for the scoped presentation. It owns the gallery’s
inner type scale, spacing, control styles, and demo layout resets while using the host’s font and
palette tokens. It does not import a global reset.

`Gallery` keeps its demo sidebar open at every viewport width and ignores any previously saved
top-level collapse state. Basics/Games/Meetings disclosures remain independent; a website host's
mobile **Choose a demo** control is separate.

The shell uses the host's available width, with a navigation rail, a full-height
sidebar divider, and a footer divider across the gallery's width. Welcome alone centers its
header and body in a bounded column; demo content keeps the remaining width. To make the footer
span the _window_, an embedding host must also remove its own outer gallery container width cap.
The website consumes pinned shared source: adopt this revision there and verify its responsive
navigation and published policy destinations separately; changing the local host does not update it.

The default local gallery uses the Katabase website’s adapted **Cobalt** theme in both light and
dark modes. `shared/theme.css` provides that application-level skin: cool paper surfaces, Inter
body type, Plus Jakarta Sans display type, JetBrains Mono code, and raised 44px controls. The local header’s theme switch saves a preference in this browser; otherwise it uses the OS
color preference. Hosts can set `data-theme="light"` or `data-theme="dark"` on the root.
The gallery itself uses body type for its headings, matching the website’s gallery adaptation.
Theme tokens come from the website’s `tokens.css` and `styles.css` at revision
`869ac4dff3382b8b35cd9b67affd043c5c07f294`; no private website modules are imported.

A host that wants those defaults can also import `shared/theme.css` and serve the supplied
`public/fonts/` assets at `/fonts/`. The font files retain their SIL Open Font Licenses beside them.
A host with its own theme imports only `shared/gallery.css` and supplies the existing `--color-*`,
`--font-*`, and optional `--shadow-key*` tokens. Keep palette/branding changes in those tokens;
keep gallery layout rules in the shared stylesheet so local and embedded views stay consistent.
The standalone gallery copy includes the skin, fonts, licenses, and all imported CSS.

Pass the chosen entries, active entry, a host link renderer, and active content to `Gallery`.
Pass `GallerySpeechControls` through its `input` slot for shared microphone, account, and usage controls in both modes. Public visitors cannot select an inference provider, enter a key, or override a remote model. Welcome and
the demo views render `GalleryCaptureControls` beside their content. Pass an absolute `privacyUrl`
to link to the host’s policy in a separate tab (`noopener noreferrer`); independent hosts may omit
it or supply their own. The local reference host passes `https://katabase.com/privacy`; Katabase’s
website host should pass the same URL after checking that its policy routes are published.
Hosts supply `termsUrl` to show Terms of Service beside Privacy Policy on Welcome and public
Settings, and “By continuing, you agree to our Terms of Service.” below each primary capture
button. The link opens separately with `noopener noreferrer`. Secondary Pause, Stop, and Cancel
actions do not show the notice. Embeds outside `Gallery`, such as a homepage game, can wrap their
content in `GalleryTermsContext` with their own Terms URL; `Gallery` inherits that URL when its
prop is omitted. No policy link is invented for hosts without a URL. The reference host supplies
`https://katabase.com/Terms`. Both policy URLs belong to the host.
Mount `GalleryConsentProvider` once above the route outlet and any standalone embeds. The first
primary click hides the notice across those views, even if microphone setup fails. Acceptance
is stored in `sessionStorage` for this tab's visit and survives navigation and reloads. If storage
is blocked, the mounted provider remembers it until the page reloads. Opening the Terms link,
secondary actions, and disabled buttons do not accept the notice. Hosts without this provider
continue to show the notice on every primary action.

Transcription, Side-by-side, Structured notes and List extraction use `mode="single-source"`.
In Structured notes and List extraction, choosing Tab audio opens the browser picker
immediately (`startOnSelect="tab"`). For other selections, press Start or Play.
Pause before changing inputs.
For tab audio, share a browser tab with audio enabled. Hiding the gallery stops capture.
Clip playback resumes from its paused position. Audio stays local; each demo's existing
text processing policy still applies. Games and Welcome keep their microphone controls.

`topicDetectionGalleryDemo` uses `mode="multiple-sources"`. Add microphones, clips or tabs
to one conversation. Sources start by default. Pass `startOnAdd={false}` to
`GalleryCaptureControls` to prepare idle sources. Each additional source
loads a separate recognizer using the selected speech model. Pause or remove one input
without interrupting the others. Hiding the gallery stops all inputs. The demo sends completed turns
to the host's model for a short conversation title. Confirm or edit the title to hold it
while transcription continues. Resume updates to reconsider the full conversation.
The [standalone demo](../examples/demos/topic-detection/README.md) also offers single-source mode.

With `startOnSelect` or `startOnAdd`, the source option itself displays the notice and
accepts Terms on activation, even if the browser chooser is later cancelled. Browsing options
and choosing an idle source never accept Terms. In `mode="multiple-sources"`, the host owns
independent streams and supplies their actions. Mark Start and Play with `kind: 'start'`;
pause, cancellation and removal are secondary. Keep file and tab requests in the click handler.
Each host owns its URLs, title metadata, not-found/loading/error handling, and router registration.
Adding an entry here makes it eligible; each consuming website still chooses what to include.
Examples continue to own their code and never import private website components.

## Stable demo transitions

Gallery renders the real demo title, description, and privacy badge from metadata before loading
the demo. `GalleryDemoHeader` keeps this header in place through loading and readiness: 36px titles
on desktop, 28px on mobile, 12px between title and description, and 32px before the demo body.
The badge sits beside the title on desktop and below the description on mobile. Content starts
32px below the gallery edge on desktop and 24px on mobile. Standard adapters suppress their embedded
introductions when this header is present; standalone views retain their original introductions.

Welcome uses the same immediate header and delayed loading frame. Its title and introduction
are available before the lazy page code. Page readiness follows code/hydration; microphone setup,
permission prompts, and speech-model downloads keep their own feedback inside the visible page.

`Gallery` keeps one `shared/GalleryDemoFrame.tsx` mounted across Welcome and demo navigation.
It owns the lazy-component Suspense boundary and one loading treatment for code loading and
runtime attachment. A frame used outside Gallery supplies the real header itself. The local
Start host supplies only the active component to Gallery:

```tsx
<Gallery activeDemo={demo} /* ...host links and settings */>
  <ClientOnly fallback={null}>
    <Component />
  </ClientOnly>
</Gallery>
```

`ClientOnly` is this host's hydration guard; browser-only hosts can render the component directly.
Avoid another loading heading or Suspense fallback inside Gallery. Keep host error boundaries
outside it. Standard demo entries use `GalleryDemo`, which reports readiness after its runtime
lease settles; custom adapters using a different lease must call `useGalleryDemoReady(settled)`.
Runtime initialization failures become visible errors rather than permanent loading states.

The frame measures the settled demo body, including later size changes, and temporarily reserves
that height while switching demos. The reserved space is quiet for the first 250ms. Longer waits
show a 16px activity ring and muted “Opening…” text at the top-left of the body. Content is revealed
as soon as its lease settles; it is never delayed to finish an animation. Timers are cleared on
readiness, navigation, and unmount. The ring becomes static for reduced-motion preferences, and the
status message is separate from the busy/hidden incoming content so assistive technology can announce it.

Incoming content stays hidden until its lease settles. Once ready, the reservation is removed and
the body takes its natural responsive height. Resize observers disconnect on transition/unmount.
Only the outgoing dimensions are retained: the old component unmounts and its runtime still stops,
drains, and closes before the incoming runtime is created. Speech preparation begins after
the lease is granted and does not delay revealing the page or start capture or inference.

## Shared input and separate demo runtimes

Mount `GallerySpeechProvider` once above the route outlet. It owns capture, recognition,
and the inference-settings provider. `shared/galleryCapture.tsx` connects the demos
to Moonshine and Vosk through a microphone session and `useTranscriber`.
Workspace builds use `createMicrophoneSession` from `@katakit/transcription/browser`.
Copies pinned to 0.3.0 use `shared/galleryMicrophone.ts` to handle late grants
with `createMicrophoneStream` until the package pin advances.
The gallery owns the stream and stops it if permission arrives after cancellation
or navigation. Choose **Default transcription model** in Settings (Configure models
in developer mode). Welcome and all demos start with that choice. The gallery saves
the model ID in this browser when local storage is available. A missing or unknown
ID falls back to Moonshine Small Streaming. Changing the default releases the old
worker without downloading a model or opening the microphone. Side-by-side model
changes last only until you leave that demo.

Moonshine reports download progress. Vosk loads its SDK on demand and downloads the
English model from `ccoreilly.github.io` without reporting byte counts. The hook's
`active` state means the adapter has started, even if the microphone is off. Pause
releases capture and clears the draft. The recognizer can still finish a turn
from words it already finalized.

The same footer sits at the bottom
of the shared sidebar in both modes, outside demo navigation, and becomes a measured bottom strip on phones.
Both modes include a round Settings button. Public Settings (`/settings`) includes the default
transcription model, account access, demo allowance, and privacy. Developer Settings opens Configure models; Configuration/Grid route
tabs above those pages switch between the two developer views.
The footer has no microphone status. The live audio level fills the microphone glyph beside a demo's Start button and
Welcome's microphone glyph. Download, cancel,
and recording actions stay in Welcome, the demo, or developer Configure models.
Download model leaves the microphone off, including without a demo attachment. Welcome’s Set up
microphone downloads the speech model if needed, then requests microphone permission.
Its button label and feedback text show where setup stands; there is no separate readiness icon.
The passive microphone glyph reflects capture and live audio levels; the adjacent button owns setup,
cancellation, testing, and stopping. Stopping capture retains readiness for this host session.
Setup progress and recovery guidance appear beside the action button. A download confirmation
remains visible after loading, including during permission setup and after stopping; selecting a
different model resets that confirmation. The transcript field stays visible throughout setup.
Listening belongs to each demo. Its button sits at the left, below the description and above the
body heading: a primary Start, then a secondary Pause, beside a microphone glyph that fills with
the level being heard. Mouse controls are 36px high; touch controls remain 44px. Setup progress
follows the button.
Welcome, listening demos, Color Clash, and Word rush all render their primary buttons through
`GalleryCaptureControls`. Its default and Welcome presentations use the shared speech owner.
The controlled `action` variant renders the same button in place using the caller's label,
disabled state, and click handler; it does not require a speech provider. Both games use this
variant for game actions while keeping round timing and permission guidance inside each game.
Their clocks start only after capture is running, and finishing stops capture.
A demo's own controls stay inside the demo. Get the code and the
data-handling badge sit at the header's top right, level with the top of the title.
Models load only after a visitor action. Standalone controls
remain independent. Navigation retains the loaded model but stops capture.
Each view acquires a runtime lease. Release keeps the outgoing sink attached until the capture
adapter finishes stopping, closes the demo session, then permits the next factory to run.
This pauses input without forcing a final segment.
The next demo starts idle with no
previous transcript. Hiding the tab stops capture; root teardown disposes the helper. A pending
start is cancelled through utility disposal so navigation during loading cannot later prompt for a
microphone. Failed downloads remain visible and retryable.

The runtime owner calls `running.stop()` once. Katakit runs plugin cleanups in reverse
registration order; gallery adapters do not call teardown methods on individual plugins.
The gallery host owns the microphone and its subscriptions. Standalone demos use the
same views with their own capture and do not import the gallery.

A host that measures usage passes `onEvent` to `GallerySpeechProvider`; see
`shared/galleryEvents.ts` for the events. The speech owner reports model changes, model-download
outcomes, microphone requests and answers, and each recording's duration and finalized segment
count. Gallery adapters report the demo actions they own, and the demo frame reports which kind
of control was clicked inside a demo. Each event carries the active demo's ID; a recording keeps
the demo it started in. Events hold keys, error codes, counts, and durations only. They never
hold audio, transcript text, prompts, model output, or control labels. A handler that throws does
not affect capture. The local host passes no handler.

A host passes one `connectModel` to `Gallery` for its model admission/transport; see
`shared/galleryModel.tsx` for the contract. Every entry with the `remoteModel` capability uses it,
so a new such demo needs no host code. Without a connection, the footer's Settings button opens a
notice that inference is unavailable; pressing it opens Settings. Each demo determines which
on-device features remain usable without inference. Public mode never falls back to a saved developer key. Every demo link stays clickable. Hosts throw `GalleryModelError` for failures they
want shown or retried. Connection controls, browser verification, and errors render
inside the active demo. Host `onAllowance` reports drive the shared footer’s “Usage” bar: the percentage
of demo credits used, yellow at 80% and red at 100%. The managed proxy charges 1 credit per chat
request and 0.02 per Jev request, regardless of question count. On-device transcription is free.
The reported value survives demo navigation under `GallerySpeechProvider`, but source/configuration
and mode changes clear it. Without valid data the footer shows no usage row, and Settings shows “Usage unavailable” with an explanation;
there is no sample or predicted usage. Without CI preview deployment configuration, the reference host has no managed allowance service, and
developer-key providers do not report a demo allowance. No usage request is made on page load.

With a personal key selected, “Usage” shows the session’s input and output token total instead of a
bar. It sums `usage.total_tokens` from received chat-completions responses, including responses a demo
rejects and retries. Missing or invalid totals mark the count as incomplete, shown as “≥” or
“Unavailable” when no tokens have been reported. Canceled requests can consume tokens that are not
reported here. The count survives demo navigation and key/model/source changes in this tab, stays
hidden in public preview, and resets on page reload. It is kept in memory, never local storage.
Neither mode estimates usage or makes a usage request on page load.

The optional `Gallery account` prop supplies a host-owned `waitlistUrl`, or signed-in identity
`user: { name, avatarUrl? }` and a real `onOpenAccount` callback. Guests get a direct **Join the
waitlist** link in the footer and Public Settings when the host supplies a destination. There is
no guest signup or sign-in menu, and missing destinations do not create placeholder actions.
Signed-in users see their image or initials and their real account action. Public Settings shows
their account summary and **Manage account**. The reference host links to
`https://katabase.com/waitlist`; embedding hosts own their destination. Pass `settingsPage` to render this shared page, and
`onOpenSettings` for mode-appropriate host navigation; developer operation recovery keeps its
separate `onConfigureOperation` callback. Neither the public page nor its navigation enables BYOK.

When the current host reports a valid allowance with zero remaining, the shared footer shows a
right-aligned exhaustion icon that opens an interactive popover on click. It links to the
host-owned waitlist destination when supplied, without inventing one otherwise; guests retain
the existing waitlist icon without an additional invitation. Only demos
declaring `remoteModel` receive sidebar markers; their links remain usable and on-device demos
remain unmarked. Unknown or invalid allowance, partial usage, and personal-key token counts do
not imply exhaustion. Word rush retains its existing inline allowance and judging errors; removing
the inline exhausted-allowance error (U12) is deferred. Embedding hosts must adopt this gallery
source revision, continue forwarding authoritative `onAllowance` reports, and supply their own
waitlist destination. A fresh page without a report remains unknown; this change does not request
or infer an allowance on load or change the host's budget policy.

Plain hover text uses `GalleryTooltip` for custom triggers (including the header switch), or
`GalleryTooltipButton` for buttons. Both share hover, focus, tap, Escape, and outside-pointer
dismissal. Side/alignment options position the panel; local CSS variables control sizing.
`galleryTooltip.css` owns the panel surface and caret for tooltips and privacy/account popovers.
Those interactive popovers retain their own link navigation, pinning, dismissal, and focus behavior.
The shared tooltip scopes its own header styles outside the gallery grid, with no global reset.

With inference configured, notes start when listening begins: that admits a remote connection and
starts sending finalized transcript text. There is no separate notes control. Stop/start capture
reuses the connection. Source changes, saving overrides, and key removal abort remote work and
retain local content; a demo that is still listening reconnects through the new source. Route exit aborts admission and model work before capture drains.
See [the notes example](../examples/demos/notes/README.md) for the generic contract.

List extraction uses a separate on-demand action: **Extract lists** sends the finalized transcript
only after dictation stops. Capture, rule edits, and source changes never start extraction.

## Developer mode and public preview

Gallery mode controls the UI and inference policy independently of build optimization:

| How the gallery runs                             | Gallery experience                                    |
| ------------------------------------------------ | ----------------------------------------------------- |
| Vite dev server (`pnpm -F @katakit/gallery dev`) | Developer                                             |
| Normal production build                          | Public                                                |
| Build with `VITE_GALLERY_DEV_MODE=true`          | Developer, in an optimized build                      |
| Hosted PR deployment                             | Developer, with the header's Preview toggle           |
| Header Preview enabled in a developer build      | Public experience, with the toggle retained to return |

Three uses of “preview” have different meanings: the header's **Preview** toggle changes the live
gallery experience; `pnpm preview` serves an existing build locally; a hosted PR preview deploys a
build for review. Neither local serving nor the deployment URL itself selects the gallery mode.

The shared gallery defaults to public mode. BYOK, Configure models/Grid, and developer recovery
controls exist only inside a host’s explicit `GalleryModeProvider developerMode={true}` opt-in.
Mount that provider inside `GallerySpeechProvider`, above the header and route outlet. Hosts own
their developer links/routes and pass `developerPage`, `renderDeveloperLink`, and
`onConfigureOperation` to Gallery. `GalleryPreviewToggle` belongs beside the host’s theme switch.
Public website builds should omit the developer opt-in; URL and local-storage flags cannot enable it.
The provider owns `isPublicPreview` and derives `isDeveloperView = developerMode && !isPublicPreview`.
UI controls and connection selection use that same effective policy; host route guards additionally
check whether the build supports developer tools.

The reference host's `src/galleryEnvironment.ts` enables developer mode on the Vite dev server or
when `VITE_GALLERY_DEV_MODE=true` is set at build time. Normal builds are public. `pnpm preview`
serves the mode compiled into the last build; setting the flag only when serving cannot change it.
To review an optimized developer build locally:

```sh
VITE_GALLERY_DEV_MODE=true pnpm -F @katakit/gallery build
pnpm -F @katakit/gallery preview
```

The PR deployment workflow sets this flag for gallery review builds. Omit it for public production
deployments. `/operations/setup` and `/operations/grid`
redirect to Welcome in public builds. In a developer build, the header’s Preview toggle switches
the live gallery into public mode. It hides developer tools and ignores developer keys, retaining
the toggle as the way back. Entering preview from a tools page opens Welcome; leaving returns to
that tools page. From a demo, the same local content remains; inference stops in both directions,
and a listening demo reconnects through the new mode's connection. Saved developer settings survive. Unsaved form edits are
ordinary page-local drafts.

Preview uses the current host’s real managed inference contract. It does not create a proxy,
account, or free allowance: a local host without that service shows the public missing-service
state rather than quietly using a developer key. Navigation into Configure models is ordinary route
navigation, so it stops/drains the outgoing demo. The loaded speech model and saved settings remain.

## Developer operation setup

Configure models groups supported work under Audio and Language. Transcription uses the delivered
local model catalogue with a download-only action. Inference offers the host’s Free demo or a personal
OpenRouter key. The API key and model ID are visible together; only the full endpoint override is
under collapsed Advanced. Defaults are `z-ai/glm-5.3` and
`https://openrouter.ai/api/v1/chat/completions`. The key authorizes an account; the model ID chooses
what runs. Structured notes needs JSON schema output. Setup saves configuration without making
an inference request.

Operation Grid derives requirements from the same selected demo catalogue. It distinguishes required
and configured, required but missing a connection, and not used. Configured means a selection exists;
downloads, microphone permission, provider credentials, and availability are checked on use. All
current demo links remain clickable. Additional operations pictured in earlier mockups are future
integrations, not placeholder controls in these pages. Account actions are a separate host integration
through the shared footer, not inference configuration.

Developer-key endpoints must support chat completions with JSON schema output and browser CORS.
HTTPS is required except for loopback HTTP endpoints; URL credentials, queries, and fragments are
rejected. Requests send the key and transcript directly to the chosen endpoint, omit cookies/referrers,
and reject redirects. They never call host admission or consume its allowance. Failures pause notes;
there is no automatic fallback. Raw provider/fetch errors never reach diagnostics.

As agreed, developer key/source/model/endpoint settings persist in **localStorage** under
`katakit.gallery.inference.v1`, surviving refresh and tab closure on that origin. Remove key deletes
the record. Cross-tab changes invalidate requests and reset open forms so stale drafts cannot restore
a removed key. Public mode and public preview ignore the record. If storage is blocked, save/removal
reports an error instead of claiming success.

Run `pnpm --filter @katakit/gallery test:ci`. Controlled tests cover public-mode key isolation,
preview cancellation/late results, explicit restarts, retained content/settings, grid requirements,
source changes, persistence/removal, missing-host/exhaustion, and request/response handling. They do
not establish live microphone behavior, provider quality, or the private host’s verification/allowance.
Website integration and real-host acceptance remain in Protozoa #2265.

The local host resolves workspace source for development. A consuming website must record its
source SHA and actual built library dependencies, test released versions when selected, and use
one React runtime. Gallery-only source updates do not require a library release.

## Hosted PR previews

The workflow builds with `--mode pr-preview` to review the branch's editable demos,
capture adapters, and workspace packages together. Reproduce that build from a Katakit checkout:

```sh
pnpm build:pkgs
VITE_GALLERY_DEV_MODE=true pnpm -F @katakit/gallery build --mode pr-preview
pnpm -F @katakit/gallery preview
```

The mode selects the source at build time. The developer flag and the header's Preview
toggle control the interface and connection policy independently. **Get the code** still
points to the public snapshot on `main`.

GitHub Actions builds this same Start app and deploys its generated Worker configuration at
`dist/server/wrangler.json`, including the worker and SDK in `dist/client/assets/`. Direct demo
links and unknown routes are handled by Start rather than an HTML fallback. `public/_headers`
supplies document and runtime isolation headers. The workflow sets `VITE_GALLERY_DEV_MODE=true`
only for the gallery PR build, so reviewers can use developer tools and the header's Preview toggle
to inspect the public experience. The CI deployment can supply managed inference through the existing ProtoZoa demo proxy; see the preview setup below.
Normal production builds remain public. See the repository's
[preview setup](../.github/PREVIEWS.md).

### Managed inference in CI deployments

Same-repository gallery PR builds receive `VITE_GALLERY_DEMO_PROXY_URL` and an exact
`VITE_GALLERY_PREVIEW_ORIGIN`. The host offers the managed connection only on that deployed origin,
in both developer and public views. Neither the header toggle nor visitor storage enables it.
Ordinary local and production builds omit this configuration. Sessions, verification, cancellation,
server-reported allowance and errors follow the website's anonymous demo flow; the existing proxy
and website budget are shared. No account sign-in or provider key is required from the reviewer.
See [the one-time Cloudflare setup](../.github/PREVIEWS.md#managed-inference-for-every-gallery-pr-preview).

Gallery CI deploys a native Worker Preview named `pr-<number>`, served at
`https://pr-<number>.katakit-preview.katabase.com`, and removes it when the PR closes. The
parent custom domain is enabled for Preview traffic only. Local builds do not create or
configure domains. Docs previews retain their workers.dev version aliases.
