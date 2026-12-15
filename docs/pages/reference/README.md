# Reference

Use Reference to configure a building block, look up its methods and observables,
or check who owns its resources. For a walkthrough that combines these pieces,
follow the [Tutorial](../concepts/README.md). For guidance on designing events,
projections, session boundaries, and replay-safe live work, see
[Event Sourcing](../event-sourcing/README.md).

- [@katakit/core](core.md): framework-independent runtime, plugin composition, and [built-in event history](core.md#built-in-event-log).
- [@katakit/persistence](plugins/persistence.md): append new events to application-owned storage.
- [@katakit/react](react/README.md): reusable React widgets, runtime hooks, and the development-only observable timeline. Start with [Developer widgets](../developer-widgets.md) for the widget concept.
- [@katakit/transcript-ingestion](plugins/transcript-ingestion.md): build live conversations from supplied text.
- [@katakit/transcription](transcription.md): capture microphone audio, stream PCM to Moonshine, and subscribe to recognition events in React.

For a runnable application, choose a [Starter](../starters/README.md). Its overview explains how a starter differs from a plugin or a feature demo.
