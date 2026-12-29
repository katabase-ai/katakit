# @katakit/transcript-ingestion

**Turn incoming text into a live conversation.** Build transcripts, notes, and interactive
experiences that respond as the conversation unfolds. The plugin assembles text supplied by
your application; it does not transcribe audio or generate notes.

Use `makeTranscriptIngestionPlugin()` to record provisional and finalized segments in Katakit's built-in event log. Read the current draft and pending turn, subscribe to completed turns, or restore the transcript from recorded history.

Forward the transcription adapter's `turnEnd` event to `input.completeTurn()`. Other producers can call the same method at their own boundaries. Changing the speaker label does not split a turn. Stopping the runtime after draining input records any pending turn.

Use `extractWordsFromSegment` for estimated word timestamps, or pipe the event log through `chunkifyTranscript` for non-overlapping messages. See the [plugin reference](../../docs/pages/reference/plugins/transcript-ingestion.md) for examples and the public streams. The host owns its recognizer; the independent [transcription utilities](../transcription/README.md) provide microphone and PCM inputs.
