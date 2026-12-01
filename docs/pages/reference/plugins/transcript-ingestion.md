# @katakit/transcript-ingestion

Record source-neutral words, utterances, and turns in Katakit's event log and reconstruct
their current snapshots. Recognition, audio capture, speaker identification, and storage belong
to the application. See [Conversations and transcripts](../../concepts/conversations-and-transcripts.md)
for the vocabulary and [Speech recognition](../../concepts/speech-recognition.md) for evidence,
sources, and timing. The independent [transcription utilities](../transcription.md) provide adapters.

## Example

```ts
import { createTranscriptSession } from '@katakit/transcript-ingestion';

const transcript = createTranscriptSession();
transcript.callbacks.onUtteranceAdded({
  id: 'line-1',
  content: { kind: 'text', text: 'Hel' },
});
transcript.callbacks.onUtteranceFinalized({
  id: 'line-1',
  content: { kind: 'text', text: 'Hello' },
});
console.log(transcript.views.utterances$.get()[0]?.text); // Hello
transcript.close();
```

This records an utterance without inventing timing, a speaker, or a containing turn.
`createTranscriptSession` owns a small ingestion runtime. To add ingestion to an existing
runtime, configure `makeTranscriptIngestionPlugin()` and use `kit.getMethods(Transcript)` and
`kit.getObservables(Transcript)` as with other plugins.

## Snapshots and lifecycle

The root entry exports all domain and event types. Adapters needing only domain contracts
can import `AudioSource`, `AudioSegment`, `Word`, `Utterance`, `UtteranceContent`, `Turn`, and
`TurnContent` from `@katakit/transcript-ingestion/types`, which references neither core nor RxJS.

`Word` owns `text`. `Utterance.content` owns either `{ kind: 'text', text }` or
`{ kind: 'words', wordIds, separator? }`. `Turn.content` similarly chooses text or
`{ kind: 'utterances', utteranceIds, separator? }`. Constituent IDs are ordered and must already
exist in the same history. A composition concatenates their current text with the literal
separator (default `''`); it does not infer spaces, punctuation, or word boundaries.

Each unit has an ID, optional `speakerId`, and optional `audio`. IDs must be unique within
their unit kind for the entire transcript history; adapters must scope provider-local IDs.
Source identity is not speaker identity. Leave unknown speaker attribution absent.

There are three events for each unit kind:

- `wordAdded`, `utteranceAdded`, `turnAdded` introduce provisional units.
- `wordUpdated`, `utteranceUpdated`, `turnUpdated` replace complete snapshots, not text deltas.
- `wordFinalized`, `utteranceFinalized`, `turnFinalized` supply final snapshots. They can
  introduce final-only units without a preceding Added event.

An Updated event requires an existing unit. Repeating an identical snapshot has no effect
(except that Finalized advances a provisional unit to final). Added with a conflicting ID
is rejected. Changed snapshots after finalization remain final and call `onWarning` with
`{ code: 'finalized-unit-corrected', unit, id }`; the default logs a warning. Replay never
repeats warnings. Corrected constituents update composed text without reopening their parents.
Finalizing a child does not itself finalize its parent or assert a new speech boundary.

The plugin exposes `addWord`, `updateWord`, `finalizeWord`, the corresponding utterance and
turn methods, `addAudioSource`, and `ingest`. They return whether an event was recorded.
The session's `callbacks` adapt these methods to `onWordAdded`, `onWordUpdated`, and so on,
including `onAudioSource`. They can be passed directly to a transcription adapter.

## Audio sources and time

Register `{ id, startedAt: Date, meta?: any }` with `addAudioSource` or `onAudioSource` before
any unit refers to it. This records `audioSourceAdded`. `startedAt` is the wall-clock instant
corresponding to offset zero; `meta` can describe the source and explain timing estimates.
Registering an existing ID with another origin is rejected; retransmission retains the
original metadata. Reprocessing the same recording preserves its source and origin. New
recordings or reset origins need new source IDs.

`AudioSegment` is `{ audioSourceId, startMs?, endMs? }`. Offsets are milliseconds relative to
that source. Supplied offsets must be finite, nonnegative, and ordered. Missing offsets stay
unknown, including when only one end is known. A recording's duration does not establish
where speech starts or ends. Event `meta.timestamp` records admission time, not audio time.

Admission copies snapshots, constituent arrays, audio spans, and source dates. Arbitrary
source metadata is retained by reference: its owner must treat it as immutable and choose a
serializer before persistence. Do not mutate accepted events or projected snapshots.

## Explicit assembly

Ingestion alone starts no timers and derives no new units. A host can attach a live policy:

```ts
const transcript = createTranscriptSession({
  assembly: { wordGapMs: 500, turnDeliveryGapMs: 1400 },
});
```

This is an explicit single-speaker-input assumption when attribution is unknown, not speaker
recognition. The policy:

- Composes finalized words into utterances. A known audio gap greater than `wordGapMs`, a
  source/speaker change, or an explicit drained-input boundary ends the current utterance.
  Word text is concatenated unchanged. Delivery of a processing chunk creates no boundary.
- Composes finalized utterances into turns with a single space between utterances. A
  source/speaker change or `turnDeliveryGapMs` of delivery inactivity ends the current turn.
  This interval is application grouping, not measured acoustic silence. Draft evidence
  cancels that timer while recognition continues.
- Records generated IDs, membership, and finalization in the log. IDs include the policy
  configuration. Corrections to an already composed constituent do not append it again.

For an existing runtime, pass `{ ingest, state$, events$ }` and the same options to
`attachTranscriptAssembly`. Attach only one assembler to a given input stream and do not feed
both provider parents and independently assembled children for the same speech.

After capture has stopped and drained, call `flush()` (also `callbacks.onStop` on a session)
to finish policy-owned units. It cannot finalize an unfinished provider draft. `close()` cancels
the policy's subscription and timer without flushing. A closed session ignores late callbacks;
its exposed raw plugin `methods` remain usable and should not be called by a released owner.
Neither operation stops capture. Core has no general runtime disposal API; retained logs and
projections remain reachable as long as the application holds them.

## Events, views, and replay

`TranscriptIngestionEvent` is the nine lifecycle events plus `audioSourceAdded`, each with core
`meta.seq` and `meta.timestamp`. `TranscriptIngestionInput` omits that core metadata for admission.

- `events$` emits individual recorded events. Use core's `skipReplay()` for live-only effects.
- `state$` exposes ID-indexed source and unit maps (`TranscriptState`).
- `audioSources$`, `words$`, `utterances$`, and `turns$` expose current arrays with `.get()`.
  Units carry `status: 'provisional' | 'final'`; utterance/turn views also resolve `text`.

Pass complete typed history as `createTranscriptSession({ initialEvents })`, or use core's
`existingEvents`. Replay restores IDs, finality, composition, and source mappings without
recognition, new IDs, warnings, or timers. Restored pending units remain pending until live
evidence or an explicit flush advances the selected policy.

The caller validates external histories and restores serialized dates before replay. This
breaking contract does not automatically migrate legacy histories. See [persistence](persistence.md)
for storage ownership.
