# chunkifyTranscript

`chunkifyTranscript(options)` from `@katakit/transcript-ingestion` is an RxJS
operator over the built-in event log's `events$`. It reads finalized
`transcriptionSegmentAdded` events, not provisional text or completed turns,
and emits derived chunks for downstream consumers. Given a running Katakit
instance that receives transcript segments:

```ts
import { EventLogPlugin } from '@katakit/core';
import { chunkifyTranscript } from '@katakit/transcript-ingestion';

const chunks$ = running
  .getObservables(EventLogPlugin)
  .events$.pipe(chunkifyTranscript({ maxWords: 40, idleMs: 2_000 }));
```

Choose `maxWords` (a positive integer) **or** `maxDurationMs` (a positive
audio duration), not both. `idleMs` can stand alone or flush a size-limited
chunk earlier when no finalized segment arrives. The operator can split a
segment between words; one word longer than the duration limit stays whole.
It emits `{ text, speaker, startMs, endMs }` without a segment ID.

Chunks do not overlap or repeat words, preserve punctuation around words,
and stay within one speaker; a speaker change flushes a remainder. A normal
end of the log flushes it too. During replay, the operator compares recorded
delivery timestamps before scheduling a timer for any still-pending remainder.
Unsubscribing cancels the idle timer and discards buffered words. Unlike
[`ConversationTurn`](conversation-turn.md), the chunk boundary may be a word
count, audio duration, speaker change, or delivery-time idle interval.
Word timestamps are estimated as described in
[`extractWordsFromSegment`](extract-words-from-segment.md).
