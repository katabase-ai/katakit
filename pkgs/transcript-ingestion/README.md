# @katakit/transcript-ingestion

**Turn incoming text into a live conversation.** Build transcripts, notes, and interactive
experiences that respond as the conversation unfolds. The plugin assembles text supplied by
your application; it does not transcribe audio or generate notes.

Use `makeTranscriptIngestionPlugin({ turnSilenceMs })` to record provisional and finalized utterances in Katakit's built-in event log. Read the current draft and pending turn, subscribe to completed turns, or restore the transcript from recorded history.

Turn assembly supports a single speaker: a change of speaker label does not split a turn. A turn completes after `turnSilenceMs` without another finalized utterance (default: 1400 ms), or when the host calls `flush()` after draining input.

See [Concepts](../../docs/pages/concepts/README.md)
for the shared speech and recognition vocabulary, and the
[API reference](../../docs/pages/reference/plugins/transcript-ingestion.md#example)
for an example and the public streams. The reference distinguishes those concepts from the
current delivery-time grouping behavior. The host owns its recognizer; the independent
[transcription utilities](../transcription/README.md) provide microphone and PCM inputs.
