# ConversationTurn

Finalized segments accumulate into a `pendingConversationTurn$` with combined
text, the first start time and the greatest end time. The producer calls
`completeTurn()` to record the pending turn with a new ID. Completed
turns are recorded as `conversationTurnAdded` events and appear on
`conversationTurns$` and `collectedConversationTurns$`.

With Moonshine or Vosk, set the [silence interval on the adapter](../../transcription/transcriber-adapter.md#turn-boundaries).
After [starting Katakit](make-transcript-ingestion-plugin.md), forward both
`segment` and `turnEnd` to ingestion:

```ts
import { moonshine } from '@katakit/transcription/adapters/moonshine';

const session = moonshine({ arch: 'small', turnSilenceMs: 900 }).create();
const input = running.getMethods(Transcript);
session.emitter.on('segment', segment => {
  input.ingestTranscriptionSegment({ ...segment, id: crypto.randomUUID(), speaker: 'mic' });
});
session.emitter.on('turnEnd', input.completeTurn);
```

Other producers can call `completeTurn()` at their own boundaries. Audio gaps
and speaker changes do not split a turn automatically. To separate speakers,
call `completeTurn()` before admitting a new speaker's first segment. Only
segments carry speaker labels.

## Shutdown and replay

Capture, recognition, and Katakit's runtime have distinct lifetimes. The host
stops admitting input intended for the outgoing runtime before calling
`running.stop()`. Runtime shutdown records any pending turn once, including
one restored from history. Keep the boundary listener connected across
microphone pauses so the adapter can still complete the turn.

The host is responsible for any final recognition results still in flight:
allow accepted results to reach the runtime before closing it. Aborting a
recognizer session can discard unfinished speech; it does not drain a pending
recognition result. On replay, projections reconstruct the pending or
completed state from recorded events without creating a new timer or a
replacement turn ID. See [`TranscriptionSegment`](transcription-segment.md)
for accepted text and
[`makeTranscriptIngestionPlugin`](make-transcript-ingestion-plugin.md#replay-and-storage)
for the replay and storage contract.
