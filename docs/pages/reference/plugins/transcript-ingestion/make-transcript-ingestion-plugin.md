# makeTranscriptIngestionPlugin

`makeTranscriptIngestionPlugin()` creates a plugin that records
supplied text in core's built-in event log. Register its
`Transcript.configure({})` result in a Katakit runtime. The application owns
its input source and runtime; the plugin does not capture audio or run a model.

```ts
import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';

const Transcript = makeTranscriptIngestionPlugin();
const running = makeKatakit({ plugins: [Transcript.configure({})] }).start();
const input = running.getMethods(Transcript);

input.updateProvisionalTranscriptionSegment({ speaker: 'mic', text: 'Hel' });
input.ingestTranscriptionSegment({
  id: 'line-1',
  speaker: 'mic',
  text: 'Hello',
  startMs: 0,
  endMs: 500,
});

console.log(running.getObservables(Transcript).pendingConversationTurn$.get()?.text);
// Hello
input.completeTurn();
running.stop();
```

Call `completeTurn()` when your producer signals a boundary. It records
the pending turn once and does nothing without pending finalized segments.
[`ConversationTurn`](conversation-turn.md) explains how to connect an adapter
and how shutdown handles a pending turn.
[`TranscriptionSegment`](transcription-segment.md) covers the accepted fields,
the `ingestTranscriptionSegment` and `updateProvisionalTranscriptionSegment`
methods, and their recorded events.

## Observables

`running.getObservables(Transcript)` exposes individual
`transcriptionSegments$`, `provisionalTranscriptionSegments$`, and
`conversationTurns$` deliveries, including replayed ones. Read the current
snapshot from `collectedTranscriptionSegments$` and
`collectedConversationTurns$` with `.get()`; `provisionalTranscriptionSegment$`
and `pendingConversationTurn$` hold the current draft and in-progress turn,
initially `null`. The event log, not another writable transcript, is the
authority for these projections.

## Replay and storage

Pass complete recorded history as `existingEvents` to `makeKatakit` to
reconstruct these views. Replay preserves recorded turn IDs and does not
start a silence timer or call a recognizer. Use core's `skipReplay()` for
effects that should run only on newly accepted events. The application owns
storage; see [persistence](../persistence.md) for saving the event log.
