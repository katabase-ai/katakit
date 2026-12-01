# @katakit/transcript-ingestion

`@katakit/transcript-ingestion` connects recognized or supplied text to Katakit's event-sourced
application state. The application owns its input sources and storage; recognition is provided
separately by utilities such as [`@katakit/transcription`](../transcription.md).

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

## Input and domain concepts

See [Conversations and transcripts](../../concepts/conversations-and-transcripts.md) for words,
utterances, turns, and speakers, and [Speech recognition](../../concepts/speech-recognition.md)
for sources, adapters, and text finality.

The plugin records supplied text as `Utterance` and groups it as `ConversationTurn`. It does
not validate that input is a complete utterance or that a group is one speaker's conversational
turn. Applications can pass final recognizer segments directly to `ingestUtterance`.

The example's `mic` speaker label is supplied by the application; it does not establish that
the recognizer identified a particular speaker.

Transcript ingestion adapts supplied evidence into core's event log as `KatakitEvent`s, while
recognition utilities remain framework-independent. Projections reconstruct the recorded
transcript without rerunning recognition. The existing event types are listed
[below](#events-and-observables).

## Configuration

`turnSilenceMs` defaults to `1400`. Each ingested finalized utterance restarts the timer. When no more arrive within that interval, the plugin records the pending turn with a new ID. The timer measures time between deliveries, not between audio timestamps.

An interval without delivered results does not establish acoustic silence: a recognizer can
buffer or process audio while speech continues. This timer is application grouping, not
model-provided turn detection.

Multi-speaker turn assembly is not currently supported. A `speaker` label describes an utterance; changing it does not split the turn, and a completed turn has no speaker label.

## Methods

- `updateProvisionalUtterance({ text, speaker })` records a draft. The current provisional becomes `null` on either a finalized utterance or a completed turn.
- `ingestUtterance({ id, text, speaker, startMs, endMs })` records the input as supplied. If a source delivers a final twice, the producer must deduplicate it to avoid recording both.
- `flush()` completes a pending turn immediately using the same event as the silence timer. Call it after the recognizer delivers its last words. With no pending turn it writes nothing.
- `close()` cancels the live turn timer without completing a turn. The input owner stops its audio source separately.

## Events and observables

`TranscriptIngestionEvent` is the union of `utteranceAdded`, `provisionalUtteranceAdded`, and `conversationTurnAdded` recorded events. Like other core events, each has `meta.seq` and `meta.timestamp`.

`meta.timestamp` records when the event was recorded, not when the speech occurred. Supplied
`startMs` and `endMs` describe audio timing separately, relative to the input's audio timeline.

- `utterances$`, `provisionalUtterances$`, and `conversationTurns$` deliver individual payloads, including replayed ones. Use core's `skipReplay()` for live-only effects.
- `collectedUtterances$` and `collectedConversationTurns$` expose arrays. Use `.get()` to read the current snapshot.
- `pendingConversationTurn$` and `provisionalUtterance$` expose the current values, initially `null`.

Supply complete recorded history via `makeKatakit({ existingEvents, plugins })` to reconstruct the projections. Replay preserves finalized turn IDs and does not start a timer. See [persistence](persistence.md) for storage and the [transcription utilities](../transcription.md) for recognition and capture.
