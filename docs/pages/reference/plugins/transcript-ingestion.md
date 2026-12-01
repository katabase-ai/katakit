# @katakit/transcript-ingestion

The plugin records utterances in core's built-in event log and groups them into conversation turns. The application supplies text and owns its audio source and storage.

## Example

```ts
import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';

const Transcript = makeTranscriptIngestionPlugin();
const kit = makeKatakit({ plugins: [Transcript.configure({})] }).start();
const input = kit.getMethods(Transcript);
input.updateProvisionalUtterance({ speaker: 'mic', text: 'Hel' });
input.ingestUtterance({ id: 'line-1', speaker: 'mic', text: 'Hello', startMs: 0, endMs: 500 });
console.log(kit.getObservables(Transcript).pendingConversationTurn$.get()?.text); // Hello
```

## Configuration

`turnSilenceMs` defaults to `1400`. Each ingested finalized utterance restarts the timer. When no more arrive within that interval, the plugin records the pending turn with a new ID. The timer measures time between deliveries, not between audio timestamps.

Multi-speaker turn assembly is not currently supported. A `speaker` label describes an utterance; changing it does not split the turn, and a completed turn has no speaker label.

## Methods

- `updateProvisionalUtterance({ text, speaker, id?, startMs?, endMs? })` records a replacement draft, preserving optional recognizer identity and audio endpoints. A final for the same speaker and ID clears the draft; a final for another identified segment or completion of an earlier turn preserves it. An unidentified draft clears on any final. An input owner can explicitly clear the draft with an empty update after stopping and draining recognition.
- `ingestUtterance({ id, text, speaker, startMs, endMs })` records the input as supplied. If a source delivers a final twice, the producer must deduplicate it to avoid recording both.
- `flush()` completes a pending turn immediately using the same event as the silence timer. Call it after the recognizer delivers its last words. With no pending turn it writes nothing.
- `close()` cancels the live turn timer without completing a turn. The input owner stops its audio source separately.

## Events and observables

`TranscriptIngestionEvent` is the union of `utteranceAdded`, `provisionalUtteranceAdded`, and `conversationTurnAdded` recorded events. Like other core events, each has `meta.seq` and `meta.timestamp`.

- `utterances$`, `provisionalUtterances$`, and `conversationTurns$` deliver individual payloads, including replayed ones. Use core's `skipReplay()` for live-only effects.
- `collectedUtterances$` and `collectedConversationTurns$` expose arrays. Use `.get()` to read the current snapshot.
- `pendingConversationTurn$` and `provisionalUtterance$` expose the current values, initially `null`.

Supply complete recorded history via `makeKatakit({ existingEvents, plugins })` to reconstruct the projections. Replay preserves finalized turn IDs and does not start a timer. See [persistence](persistence.md) for storage and the [transcription utilities](../transcription.md) for recognition and capture.
