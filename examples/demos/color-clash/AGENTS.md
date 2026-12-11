# Working on Color clash

The [README](README.md) describes what this example demonstrates. This guide covers
running and modifying an independent copy.

## Setup and commands

Use Node.js 24 or newer and pnpm 11.9.0. To get the example:

```sh
npx degit katabase-ai/katakit/examples/demos/color-clash color-clash
cd color-clash
```

From the copied directory:

```sh
pnpm install
pnpm dev
```

Open the localhost URL printed by Vite. `pnpm build` creates `dist/`, `pnpm tsc`
checks types, and `pnpm test:ci` runs tests. Keep the whole directory when copying
it again; dependencies and speech assets are declared locally.

## Use the demo

Choose **Play** and grant microphone access. The first play downloads an English
speech model. Say the ink color of the displayed word, not the written word. The
20-second round scores matching answers; **Play again** starts a fresh round.
Microphone audio and recognized text stay on your device. Leave the page to stop
and dispose of the standalone microphone owner.

## Code organization

- `src/App.tsx` mounts React and imports `src/standalone.css`, which contains standalone
  theme defaults and global resets. Do not import it from gallery-owned code.
- `src/color-clash/ColorClashApp.tsx` owns the standalone microphone hook and
  provides `MicrophoneTranscriberContext`. Its keyed game remounts for Play Again;
  the microphone owner stays outside that game. Its page header is a local copy of
  the standalone presentation; no gallery capture provider is imported.
- `src/color-clash/ColorClash.tsx` shows setup and permission recovery from the
  integration-layer-owned microphone state. It mounts the game runtime only while capture is
  running, reads game and transcript observables, and renders Play Again after expiry.
  `src/color-clash/style.css` styles only the game, so the gallery can embed it
  without importing a standalone reset.
- `src/color-clash/events.ts` defines typed `KatakitEvent` game facts. The local
  `plugin.ts` projects phase, target, score, and mistakes from the event log; it
  chooses targets and accepts spoken colors. Its `[START]` records the first target
  and deadline, arms the 20-second expiry timer, and returns timer cleanup. An
  effect consumes speech from `TranscriptIngestionPlugin`. The plugin does not own
  microphone capture.
- `src/color-clash/useColorClashKatakit.ts` creates one runtime for the mounted
  game, connects microphone callbacks to transcript ingestion, and computes the
  remaining time for display on a separate interval. Unmount releases that interval
  and stops the runtime through `useKatakitInit`; the integration layer still owns capture.
- `tests/` covers speech ingestion, history restoration, expiry and cleanup,
  capture-state changes, and permission recovery. Keep tests on behavior, not file placement.

## Modification rules

Keep application code, styles, and assets inside this directory and import Katakit
through public package entry points. Integration-specific microphone and action controls
belong in the standalone app or the gallery adapter, not in a shared package.
The gallery adapts its microphone lease to `MicrophoneTranscriberContext` and supplies
its own consent-bearing Play control; the copied demo does not import gallery code.
The game log belongs to one mounted game. Keep game content in the event projection,
not a second writable snapshot. The standalone microphone hook and gallery lease own
capture, while the plugin owns its deadline timer and the hook owns its 100ms display
clock. None is recreated by reconstructing the event history; no persistent storage
is chosen by this example. Follow the [shared event-sourcing design guide](https://github.com/katabase-ai/katakit/blob/main/docs/pages/event-sourcing/designing.md)
for replay and resource ownership.

## Event model

Microphone setup precedes the game: once capture is running and the runtime starts,
`gameStarted` records the first chosen target and a 20-second deadline. Each
recognized color records `targetMatched` (including the next chosen target) or
`targetMissed`; `gameEnded` records deadline expiry or an explicit capture-stop
reason. Expiry ends the game but does not itself stop microphone capture; the
integration layer releases capture when its page or gallery lease ends. `game$` projects
those facts, not a second writable board. Transcript
ingestion also records accepted final and provisional utterances; the current
provisional text and the countdown display are transient views. Reconstruct game
and transcript content from the complete typed in-memory event history before
starting live work. Do not draw replacement targets, start capture, or arm a timer
as part of replay. The demo does not decode serialized history or persist events.
Play Again remounts the game with a fresh log, rather than resetting the old one.

## Hosting and verification

Microphone access needs a secure, cross-origin-isolated context. Vite supplies the
headers on localhost. Static hosting must serve `Cross-Origin-Opener-Policy: same-origin`
and `Cross-Origin-Embedder-Policy: require-corp` on the document and runtime assets.
The Vite `transcriptionAssetsPlugin` copies the worklet, workers, and WASM files to
`dist/transcription-assets/`; deploy those assets with the page.

After changes, run `pnpm tsc`, `pnpm test:ci`, and `pnpm build`. For changes to UI,
speech, or capture, also check in a supported browser:

- Grant microphone access, speak an ink color, and verify the score increments;
  saying the written word does not score.
- Let the 20-second clock expire, confirm Time’s up and Play Again, then start a
  fresh round without restarting capture. Confirm the old game timer is cleared.
- Recover from denied microphone permission and check model-download feedback.
- Check a narrow layout and keyboard access; navigate away while listening and
  confirm that capture stops and releases its resources.

Builds and synthetic tests do not establish real recognition quality or microphone
behavior. Report manual checks separately.
