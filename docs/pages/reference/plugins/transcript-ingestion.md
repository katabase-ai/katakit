---
featureMaturity:
  level: experimental
---

# @katakit/transcript-ingestion

`@katakit/transcript-ingestion` accepts **text segments** from an application,
records them in core's built-in event log, and derives a live transcript and
conversation turns. It does not capture audio, load a speech model, or own a
recognizer. The application can supply text from
[@katakit/transcription](../transcription.md), another recognition service,
or another text source that can supply the required timestamps.

```text
audio source → recognizer → application connection → ingestion methods
                                                  → event log → transcript views
```

The application owns the connection: it supplies a unique ID, speaker label,
and audio timestamps for each accepted final segment, and decides what to do
with provisional text. Recognizer notifications are transient pub/sub
messages; `transcriptionSegmentAdded`, `provisionalTranscriptionSegmentAdded`,
and `conversationTurnAdded` are **recorded Katakit events**. See
[`makeTranscriptIngestionPlugin`](transcript-ingestion/make-transcript-ingestion-plugin.md)
for setup, observables, and replay.

## Connect recognized text

<a id="example"></a>For example, a React component with access to a Moonshine
transcriber and a running Katakit instance can subscribe where that runtime lives, rather than
coupling the long-lived microphone owner to one runtime:

```tsx
import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import type { MoonshineEvents } from '@katakit/transcription/adapters/moonshine';
import { useTranscriber, useTranscriberListeners } from '@katakit/transcription/react';

const Transcript = makeTranscriptIngestionPlugin();
const running = makeKatakit({ plugins: [Transcript.configure({})] }).start();

function IngestionConnection({
  transcriber,
}: {
  transcriber: ReturnType<typeof useTranscriber<MoonshineEvents>>;
}) {
  const input = running.getMethods(Transcript);
  useTranscriberListeners(transcriber, {
    provisionalSegment: ({ text }) =>
      input.updateProvisionalTranscriptionSegment({ speaker: 'mic', text }),
    segment: ({ text, startMs, endMs }) =>
      input.ingestTranscriptionSegment({
        id: crypto.randomUUID(),
        speaker: 'mic',
        text,
        startMs,
        endMs,
      }),
  });
  return null;
}
```

This shows the **connection only**: the host must own the audio source,
transcriber, runtime lifetime, and subscription placement. The ID is generated
once when each result is accepted; if a producer can resend a final result,
deduplicate it before this call instead of generating a new ID for the resend.
Unmount the listener before stopping or replacing its runtime. Do not assume
that the current Moonshine adapter's `stop()` has acknowledged a complete
drain; see [adapter lifecycle](../transcription/transcriber-adapter.md#direct-adapter-use-and-limits).

## Choose the next page

- <a id="configuration"></a><a id="methods"></a>
  <a id="events-and-observables"></a>[`makeTranscriptIngestionPlugin`](transcript-ingestion/make-transcript-ingestion-plugin.md)
  covers setup, methods, observables, and replay.
- [`TranscriptionSegment`](transcript-ingestion/transcription-segment.md) covers
  finalized input, IDs, and provisional events.
- [`ConversationTurn`](transcript-ingestion/conversation-turn.md) covers
  silence-based grouping, shutdown, and pending turns.
- <a id="word-timestamps-and-transcript-chunks"></a>
  [`extractWordsFromSegment`](transcript-ingestion/extract-words-from-segment.md)
  estimates word timestamps; [`chunkifyTranscript`](transcript-ingestion/chunkify-transcript.md)
  emits non-overlapping chunks for downstream consumers.
