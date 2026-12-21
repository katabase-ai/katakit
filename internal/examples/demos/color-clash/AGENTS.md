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

The page prepares Moonshine Small Streaming by default. Use **Transcription model**
to choose another Moonshine size or Vosk Small US English before playing or between
rounds. Choose **Play** and grant microphone access. Say the ink color of the displayed word, not the written word. The
20-second round scores matching answers; **Play again** starts a fresh round.
Microphone audio and recognized text stay on your device. The round deadline
stops capture; the score stays visible until **Play Again**. Cancel during model
preparation to leave the setup screen without requesting a microphone.

## Code organization

- `src/App.tsx` mounts React and imports `src/standalone.css`, which contains standalone
  theme defaults and global resets. Do not import it from gallery-owned code.
- `src/color-clash/ColorClashApp.tsx` owns `useMicrophone()` and passes its stream
  and sample rate to `useTranscriber()`. Play waits for the hook's `active` state
  before requesting capture. Retry a denied permission without reloading the model.
  Each successful Play mounts a fresh round; the transcriber stays mounted between rounds.
- `src/color-clash/ColorClash.tsx` receives the host's transcriber as a prop.
  `useTranscriberListeners()` delivers provisional text and final timed segments
  into the current round's ingestion plugin. Assign an ID when accepting a final
  segment. Read the transcript and score from projections; stop accepting deliveries
  after expiry. Only the countdown display needs a repeating timer.
- `src/color-clash/events.ts` defines typed `KatakitEvent` domain facts. The local
  `plugin.ts` projects the board, score, mistake and phase from the event log and
  admits game commands. `useColorClashKatakit.ts` binds one runtime to one round
  through `useKatakitInit()`. Its plugin owns the deadline. The live speech effect
  counts the same color at the same word position once across revisions and the final
  delivery; the next line can contain the same answer again.
- `tests/` covers timing, provisional/final speech, retries, cancellation, and
  the capture-stop boundary. Keep tests on behavior, not file placement.

## Modification rules

Keep application code, styles, and assets inside this directory and import Katakit
through public package entry points. Host-specific microphone and action controls
belong in the standalone app or the gallery adapter, not in a shared package.
The game log belongs to one round. The standalone microphone hook owns capture,
while the view owns and clears its display clock. Neither is
recreated by a replayed event; no persistent storage is chosen by this example.

## Event model

The instruction screen is transient setup. After Play acquires capture,
`gameStarted` records the first chosen target and a 20-second deadline.
Leaving during setup creates no round history. Each accepted
color records `targetMatched` (including the next chosen target) or `targetMissed`;
`gameEnded` records the end of the round. `game$` projects these facts.
Transcript ingestion owns provisional and final recognition events; the live
word-position deduplication and display clock do not run during replay.

## Hosting and verification

Microphone access needs a secure, cross-origin-isolated context. Vite supplies the
headers on localhost. Static hosting must serve `Cross-Origin-Opener-Policy: same-origin`
and `Cross-Origin-Embedder-Policy: require-corp` on the document and runtime assets.
The transcription package builds the inline Moonshine worker. Its SDK loads from jsDelivr;
the model weights download from Moonshine. Vosk loads its bundled SDK on demand and
downloads its US English model from `ccoreilly.github.io`. No static `transcription-assets/`
directory is produced. In a workspace checkout, build `@katakit/transcription`
and `@katakit/react` before running the demo.

After changes, run `pnpm tsc`, `pnpm test:ci`, and `pnpm build`. For changes to UI,
speech, or capture, also check in a supported browser:

- Grant microphone access, speak an ink color, and verify the score increments;
  saying the written word does not score. Check that the first provisional line
  appears before a final segment has arrived.
- Let the 20-second clock expire and confirm capture stops. Switch engines and check that replay starts a
  clean round, without stopping the newly acquired microphone.
- Cancel during model download and recover from denied microphone permission.
- Check a narrow layout and keyboard access; navigate away while listening and
  confirm that capture stops and releases its resources.

Builds and synthetic tests do not establish real recognition quality or microphone
behavior. Report manual checks separately.
