# Working on conversation bingo

The [README](README.md) describes what this example demonstrates. This guide covers
running and modifying an independent copy.

## Setup and commands

Use Node.js 24 or newer and pnpm 11.9.0. To get the example:

```sh
npx degit katabase-ai/katakit/examples/demos/bingo conversation-bingo
cd conversation-bingo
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

Choose a **Transcription model** (Moonshine Small Streaming by default, other Moonshine
sizes or Vosk Small US English), then choose Play and grant microphone permission.
Models download on first use. The card is dealt only after capture starts. Audio stays
in the browser. Play is centered in the empty play area; once dealt, a separate
control above the card pauses and resumes listening without replacing the card.
Pause to change models without clearing the board or transcript. Both reset on reload.

Choose a word list in Settings to prepare a new round; changing lists stops and drains
active microphone capture before clearing the old card. Play deals the new card. Finalized speech feeds transcript ingestion
and Bingo matching; provisional recognition appears in italics without marking squares.
Click a square to mark or unmark it, including to correct recognition mistakes.

## Code organization

- `src/App.tsx` mounts React, loads the standalone base styles, and owns the
  standalone microphone hook and floating DevTools. Import the domain
  component directly when embedding the demo; the app entry mounts the page on load.
- `src/bingo/bingo.tsx` renders the game box with centered initial Play, the
  in-round Pause/Resume control, Settings, card, and live
  transcript bar; it places the detailed transcript widget beside the game.
  A view-only portal keeps the game controls mounted while the round initializes
  and places the round-owned transcript in the sibling side panel. It imports
  the Bingo-specific `style.css`.
- `src/bingo/` also contains events, the plugin, word lists, and `useBingoKatakit.ts`.
- `tests/` covers the plugin and word lists.
- `src/ui/TranscriptColumn.tsx` frames the side panel outside the game box and
  links the shared plain-props sidebar frame and renders the `@katakit/react`
  Transcript Turns widget. The bar below the card is a compact live view of the
  same data and does not announce speech twice.
- `src/ui/` contains local controls, the standalone page header and passive microphone
  display. The latter two are complete local copies shared with other demos; they do not
  own capture or depend on the gallery. Keep domain components outside this directory.
- `src/standalone.css` contains the standalone theme, reset and capture presentation;
  import it only from `src/App.tsx`. `src/ui/controls.tsx` imports its own `controls.css`.
- `src/bingo/style.css` contains Bingo-specific layout styling.

## Modification rules

Keep application code, styles, and assets inside this directory and import Katakit
through public package entry points. Keep controls local so a copied application can
change its appearance without adopting a shared UI package.

Game content comes from logged events. Keep provisional text and microphone activity
separate from durable game content. A new round gets a new runtime; replay must not
start recognition or draw replacement squares.

The standalone microphone hook owns capture. `useBingoKatakit` uses `useKatakitInit` to
start the round's runtime and stop it on effect cleanup. Transcript ingestion finalizes
pending input through its own `[START]` cleanup. Components own their callback subscriptions.

## Event model

The local [event definitions](src/bingo/events.ts) and [plugin](src/bingo/plugin.ts) model one
round. `gameStarted` records the actual dealt squares; `squareManuallyChanged` records a
player's explicit mark or unmark; `squareSpoken` records a speech match that marks a square.
The two input events preserve their different behavior and provenance. The plugin derives
`squares$`, `marked$`, and `winningLanes$` from these facts, without a second writable board.

A new round gets a new runtime and history. Play starts capture before the runtime is
created and the card is dealt. Changing lists drains capture before discarding the old
round; pausing and resuming preserves its card. Replay reads the recorded layout and marks rather than
dealing again or matching the transcript again. History remains in memory for the round;
this demo does not import saved games. [Projection tests](tests/plugin.test.ts) compare
live board content with a fresh runtime seeded with the recorded Bingo events.

See [Designing event-sourced applications](https://github.com/katabase-ai/katakit/blob/main/docs/pages/event-sourcing/designing.md)
for the general design method and resource-ownership requirements.

## Hosting and verification

Microphone access needs a secure, cross-origin-isolated context. Vite supplies the
headers on localhost. Static hosting must serve `Cross-Origin-Opener-Policy: same-origin`
on the document and `Cross-Origin-Embedder-Policy: require-corp` on the document and
runtime assets. Deploy the Vite output including the Moonshine worker and Vosk SDK.
Moonshine loads its SDK from jsDelivr; Vosk downloads its model from `ccoreilly.github.io`.

After changes, run `pnpm tsc`, `pnpm test:ci`, and `pnpm build`. Test deliberately at
behavior boundaries rather than mirroring implementation details. For UI or capture
changes, also check in a browser:

- Start/stop capture, model loading, and denied microphone permission.
- Speak a card phrase with each engine and verify the matching square and retained marks.
- Click squares and change word lists; check the new round and transcript reset.
- Check narrow layouts and keyboard access; inspect the DevTools timeline in development.

Builds and synthetic tests do not establish real microphone or recognition behavior.
Report manual checks separately.
