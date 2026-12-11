# Word rush

Speak answers to a timed challenge and collect qualifying answers on a sticky-note board. The
browser transcribes speech locally; a model supplied by the integration layer extracts candidates and judges them.
You can remove mistaken answers, retry judging, and start another round. The board and transcript
are held in memory for the current round, including its final judging results.

This demo connects `@katakit/transcript-ingestion` to an event-sourced game plugin. The game owns
judging and expiry; the application owns microphone capture, admission, and fresh round runtimes.
Views read projections directly and keep only the countdown display local. The standalone app
and gallery use the same feature code without importing one another. A thin derived stream also
exposes individual words as their utterances finalize, without recording duplicate word events.

See [AGENTS.md](AGENTS.md) for independent setup, model requirements, code organization,
customization, hosting, and manual verification.
