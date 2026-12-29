# extractWordsFromSegment

`extractWordsFromSegment(segment)` from `@katakit/transcript-ingestion`
estimates word times from a finalized
[`TranscriptionSegment`](transcription-segment.md). This derived view is not a
new recorded event.

It returns `{ text, startMs, endMs }` for each word-like token. It uses Unicode
word boundaries and distributes the segment's
audio interval in proportion to grapheme count, with each inter-word
whitespace gap weighted as one quarter of a grapheme. Punctuation alone
returns no words. These are **estimates**, not model-provided word alignment.

For example, `"a cat!"` over 425 ms yields `a` at 0–100 ms and `cat` at
125–425 ms. Input timestamps must be finite and ordered; the output uses the
same audio clock as the input segment. For a stream of non-overlapping pieces
from recorded segments, see [`chunkifyTranscript`](chunkify-transcript.md).
