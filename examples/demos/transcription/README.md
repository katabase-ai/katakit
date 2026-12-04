# Local transcription

Record speech in your browser and read it as conversation turns. Compare Moonshine's
live provisional text with Whisper's chunked transcription, switching models between
recordings. Audio stays on your device; models download on first use.

This example demonstrates local microphone capture, model selection, and connecting
recognition callbacks to Katakit transcript ingestion and a React transcript view.
An audio-time swim lane plot shows utterances grouped into turns, with pending turns
outlined until they complete.
Moonshine's live draft appears as plain text inside the Utterances lane. Finalization
replaces it with a duration bar for that utterance, using its supplied audio interval.

See [AGENTS.md](AGENTS.md) for setup, code organization, customization, and checks.
Those instructions are for both people and coding agents.
