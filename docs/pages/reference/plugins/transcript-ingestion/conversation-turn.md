# ConversationTurn

Finalized segments accumulate into a `pendingConversationTurn$` with combined
text and the start/end audio times. A turn completes after a pause in
**delivery**, not after an audio-timestamp gap or a change of speaker. Completed
turns are recorded as `conversationTurnAdded` events and appear on
`conversationTurns$` and `collectedConversationTurns$`.

Set the silence interval when creating the plugin:

```ts
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';

const Transcript = makeTranscriptIngestionPlugin({ turnSilenceMs: 1_400 });
```

`turnSilenceMs` defaults to 1,400 ms and must be nonnegative. Each finalized
segment resets the timer. A `speaker` label is stored on a segment, but changing
it does not split a turn; completed turns do not carry a speaker label. If an
application needs speaker-separated turns, it must use another grouping rule
outside this plugin rather than infer diarization from these turns.

## Shutdown and replay

Capture, recognition, and Katakit's runtime have distinct lifetimes. The host
stops admitting input intended for the outgoing runtime before calling
`running.stop()`. On runtime stop, the plugin cancels its timer and records
any pending turn once. It also completes a pending turn restored from history.
Stopping a capture source alone leaves the runtime live, so its pending turn
can still complete on the silence timer.

The host is responsible for any final recognition results still in flight:
stop or drain its input source according to that recognizer's actual contract
before closing the receiving runtime. The current Moonshine adapter does not
acknowledge that all results have been delivered when `stop()` returns; do not
rely on that call alone as a drain guarantee. On replay, projections reconstruct
the pending or completed state from recorded events without creating a new
timer or a replacement turn ID. See [`TranscriptionSegment`](transcription-segment.md)
for accepted text and
[`makeTranscriptIngestionPlugin`](make-transcript-ingestion-plugin.md#replay-and-storage)
for the replay and storage contract.
