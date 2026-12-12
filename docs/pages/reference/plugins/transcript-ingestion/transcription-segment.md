# TranscriptionSegment

The plugin accepts source-neutral text. A finalized `TranscriptionSegment`
contains `{ id, text, speaker, startMs, endMs }`; `startMs` and `endMs` are
times on the input audio clock. The producer supplies the identity, label, and
times. Recognition adapters may not provide all of them—for example, Moonshine
emits text and times but no application ID or speaker. Adapt these values at
the [application connection](../transcript-ingestion.md#connect-recognized-text),
not inside the ingestion plugin.

## Accept finalized and provisional text

Create a plugin with [`makeTranscriptIngestionPlugin`](make-transcript-ingestion-plugin.md),
register `Transcript.configure({})`, and retrieve its methods from the running runtime:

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
[turn-silence timer](conversation-turn.md). It does not deduplicate repeated finals. The
producer must recognize retransmissions before calling it, or both copies
become application facts. The plugin records completed turns as
`conversationTurnAdded` events. These three types form
`TranscriptIngestionEvent`; each recorded event receives core's `meta.seq`
and `meta.timestamp`.

## Read segments

`running.getObservables(Transcript)` provides `transcriptionSegments$` and
`provisionalTranscriptionSegments$` for individual payload deliveries,
including replayed ones. `collectedTranscriptionSegments$` holds the finalized
segments as an array; use `.get()` to read its current snapshot.
`provisionalTranscriptionSegment$` holds the current draft, initially `null`.
The draft becomes `null` when a final segment or completed turn arrives.

The event log is the authority for transcript content. See
[`makeTranscriptIngestionPlugin`](make-transcript-ingestion-plugin.md#replay-and-storage)
for replay and storage, and [`ConversationTurn`](conversation-turn.md) for
the pending and completed turn projections.
