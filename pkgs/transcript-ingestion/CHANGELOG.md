# Changelog

## 0.4.0

- **Breaking:** Replace `Utterance` with `TranscriptionSegment` in types, methods and observables, including `ingestTranscriptionSegment` and `updateProvisionalTranscriptionSegment`. Before replay, rename `utteranceAdded` to `transcriptionSegmentAdded` and `provisionalUtteranceAdded` to `provisionalTranscriptionSegmentAdded`. Keep payloads and metadata intact.
- **Breaking:** Move `turnSilenceMs` from `makeTranscriptIngestionPlugin()` to Moonshine or Vosk. Forward `turnEnd` to `input.completeTurn()` or call it at your own boundaries. Runtime shutdown still completes a pending turn.
- Estimate word timestamps with `extractWordsFromSegment` and use `chunkifyTranscript` to group words into non-overlapping chunks by word count, audio duration or delivery pauses.

## 0.3.0

- **Breaking:** Remove `flush()` and `close()`. At session end, drain the input and call `running.stop()` to finalize the pending turn and cancel its silence timer. During a continuing session, let delivery silence finalize the turn. Register persistence before ingestion so it can save the final turn.
- Overlapping segments now retain the furthest end timestamp.

## 0.2.0

- Restore draft text, pending turns, and completed turns from core's event log without restarting timers or generating replacement IDs.
- **Breaking:** Provisional input now takes `{ text, speaker }`; finalized input takes `{ id, text, speaker, startMs, endMs }`. Deduplicate retransmissions at the source.
- **Breaking:** Use core's log instead of local `events$` or `forward` callbacks. `conversationTurns$` now emits individual turns; use `collectedConversationTurns$` for the list. Read in-progress text from the draft and pending-turn projections.
- **Breaking:** Start a fresh runtime instead of calling `reset()`. Drain input and call `flush()` before `close()`, which now only cancels the silence timer.

## 0.1.0

- Initial release of source-neutral transcript ingestion with segment deduplication, provisional text, and silence-delimited conversation turns.
- Expose live observables, flush/reset/close methods, and optional event-forwarding callbacks.
- Keep transcript state in memory; forwarded history is not automatically restored.
