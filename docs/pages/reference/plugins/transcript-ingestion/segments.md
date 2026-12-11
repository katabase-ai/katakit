# Segments and event history

The plugin accepts source-neutral text. A finalized `TranscriptionSegment`
contains `{ id, text, speaker, startMs, endMs }`; `startMs` and `endMs` are
times on the input audio clock. The producer supplies the identity, label, and
times. Recognition adapters may not provide all of them—for example, Moonshine
emits text and times but no application ID or speaker. Adapt these values at
the [application connection](../transcript-ingestion.md#connect-recognized-text),
not inside the ingestion plugin.

## Methods and recorded events

Create the plugin with `makeTranscriptIngestionPlugin({ turnSilenceMs? })`,
register `Transcript.configure({})`, and retrieve its methods from the running
runtime:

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
```

`updateProvisionalTranscriptionSegment({ speaker, text })` records a
`provisionalTranscriptionSegmentAdded` event. It is a draft, not a finalized
segment; the current provisional projection becomes `null` when a final
segment or completed turn arrives. Because drafts are recorded, a producer
should decide deliberately which provisional revisions to admit.

`ingestTranscriptionSegment(segment)` records a
`transcriptionSegmentAdded` event with the supplied fields and restarts the
[turn-silence timer](turns.md). It does not deduplicate repeated finals. The
producer must recognize retransmissions before calling it, or both copies
become application facts. The plugin records completed turns as
`conversationTurnAdded` events. These three types form
`TranscriptIngestionEvent`; each recorded event receives core's `meta.seq`
and `meta.timestamp`.

## Read the transcript

`running.getObservables(Transcript)` provides:

- `transcriptionSegments$`, `provisionalTranscriptionSegments$`, and
  `conversationTurns$`: individual payload deliveries, including replayed ones.
- `collectedTranscriptionSegments$` and `collectedConversationTurns$`: arrays
  of finalized segments and completed turns, respectively. Use `.get()` to
  read the current snapshot.
- `provisionalTranscriptionSegment$` and `pendingConversationTurn$`: the
  current draft and in-progress turn, initially `null`.

Use core's `skipReplay()` for effects that should run only on newly accepted
events. The event log is the authority for transcript content; views read
these projections rather than maintaining a second writable transcript.
Pass complete recorded history as `existingEvents` to `makeKatakit` to
reconstruct them. Replay preserves recorded turn IDs and does not start the
turn-silence timer or call a recognizer. [Persistence](../persistence.md)
covers application-owned storage, while [conversation turns](turns.md)
explains completion at shutdown.
