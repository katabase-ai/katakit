---
featureMaturity:
  level: experimental
---

# @katakit/transcript-ingestion

The plugin records segments in core's built-in event log and groups them into conversation turns. The application supplies text and owns its audio source and storage.

## Example

```ts
import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';

const Transcript = makeTranscriptIngestionPlugin();
const kit = makeKatakit({ plugins: [Transcript.configure({})] }).start();
const input = kit.getMethods(Transcript);
input.updateProvisionalTranscriptionSegment({ speaker: 'mic', text: 'Hel' });
input.ingestTranscriptionSegment({
  id: 'line-1',
  speaker: 'mic',
  text: 'Hello',
  startMs: 0,
  endMs: 500,
});
console.log(kit.getObservables(Transcript).pendingConversationTurn$.get()?.text); // Hello
```

## Configuration

`turnSilenceMs` defaults to `1400`. Each ingested finalized segment restarts the timer. When no more arrive within that interval, the plugin records the pending turn with a new ID. The timer measures time between deliveries, not between audio timestamps.

A `speaker` label describes a segment. Changing the label does not split the turn, and a completed turn has no speaker label.

## Methods

- `updateProvisionalTranscriptionSegment({ text, speaker })` records a draft. The current provisional becomes `null` on either a finalized segment or a completed turn.
- `ingestTranscriptionSegment({ id, text, speaker, startMs, endMs })` records the input as supplied. If a source delivers a final twice, the producer must deduplicate it to avoid recording both.

Pausing the microphone stops new audio. It does not force the recognizer to finalize a draft. The plugin can still have a pending turn until its silence timer expires.

When ending the visit, finish forwarding queued audio and keep the plugin connected while the recognizer stops. For [Moonshine](../transcription.md#moonshine), await `adapter.stop()` so any final `segment` events reach `ingestTranscriptionSegment`. Then call `kit.stop()` to cancel the timer and record any pending turn once, including a turn restored from history.

## Events and observables

`TranscriptIngestionEvent` is the union of `transcriptionSegmentAdded`, `provisionalTranscriptionSegmentAdded`, and `conversationTurnAdded` recorded events. Like other core events, each has `meta.seq` and `meta.timestamp`.

- `transcriptionSegments$`, `provisionalTranscriptionSegments$`, and `conversationTurns$` deliver individual payloads, including replayed ones. Use core's `skipReplay()` for live-only effects.
- `collectedTranscriptionSegments$` and `collectedConversationTurns$` expose arrays. Use `.get()` to read the current snapshot.
- `pendingConversationTurn$` and `provisionalTranscriptionSegment$` expose the current values, initially `null`.

Supply complete recorded history via `makeKatakit({ existingEvents, plugins })` to reconstruct the projections. Replay preserves finalized turn IDs and does not start a timer. See [persistence](persistence.md) for storage and the [transcription utilities](../transcription.md) for recognition and capture.

## Word timestamps and transcript chunks

`extractWordsFromSegment(segment)` returns an array of `{ text, startMs, endMs }`. Times are estimates on the input audio clock. Unicode word boundaries determine what counts as a word. Each word receives time proportional to its grapheme count, and each whitespace gap between words weighs one quarter of a grapheme. For example, `"a cat!"` over 425 ms yields `a` at 0–100 ms and `cat` at 125–425 ms. Punctuation alone yields no words.

```ts
import { EventLogPlugin } from '@katakit/core';
import { chunkifyTranscript } from '@katakit/transcript-ingestion';

const chunks$ = kit
  .getObservables(EventLogPlugin)
  .events$.pipe(chunkifyTranscript({ maxWords: 40, idleMs: 2_000 }));
```

This emits after 40 words or two seconds without a finalized segment. To size chunks by audio duration instead, use `{ maxDurationMs: 15_000 }`. Choose either `maxWords` or `maxDurationMs`; passing both is an error. Either can split a segment between words, but a word longer than the duration limit stays whole.

Use `idleMs` alone to chunk only on delivery pauses, or add it to either size limit to flush early. The operator uses recorded delivery timestamps during replay. Provisional text and turn events do not contribute words or reset the deadline.

Each message contains `text`, `speaker`, `startMs`, and `endMs`. Chunks preserve punctuation around words, stay within one speaker, and never repeat words from the previous chunk. A speaker change or normal log completion emits any remainder. Unsubscribing cancels the idle timer and discards buffered words.
