# Words and transcript chunks

`@katakit/transcript-ingestion` also provides utilities for downstream
consumers that need smaller, timed pieces of a transcript. These are derived
views, not additional recorded application facts.

## Estimate word times

`extractWordsFromSegment(segment)` returns `{ text, startMs, endMs }` for each
word-like token. It uses Unicode word boundaries and distributes the segment's
audio interval in proportion to grapheme count, with each inter-word
whitespace gap weighted as one quarter of a grapheme. Punctuation alone
returns no words. These are **estimates**, not model-provided word alignment.

For example, `"a cat!"` over 425 ms yields `a` at 0–100 ms and `cat` at
125–425 ms. Input timestamps must be finite and ordered; the output uses the
same audio clock as the input segment.

## Assemble non-overlapping chunks

`chunkifyTranscript(options)` is an RxJS operator over the built-in event
log's `events$`. It reads finalized `transcriptionSegmentAdded` events,
not provisional text or completed turns:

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
[conversation turns](turns.md), the chunk boundary may be a word count,
audio duration, speaker change, or delivery-time idle interval.
