# Reference

Use Reference to configure a building block, look up its methods and observables,
or check who owns its resources. For a walkthrough that combines these pieces,
follow the [Tutorial](../concepts/README.md). For guidance on designing events,
projections, session boundaries, and replay-safe live work, see
[Event Sourcing](../event-sourcing/README.md).

- [@katakit/core](core.md): framework-independent runtime, plugin composition, and [built-in event history](core.md#built-in-event-log).
  - [makeKatakit](core/make-katakit.md): create and start a runtime.
  - [makeKatakitPlugin](core/plugins.md): define a plugin's methods and observables.
  - [makeEffect](core/effects.md): react to observable deliveries.
  - [Reactive helpers](core/reactive-helpers.md): compose and inspect streams.
- [@katakit/persistence](plugins/persistence.md): append new events to application-owned storage.
- [@katakit/react](react/README.md): reusable React widgets, runtime hooks, and the development-only observable timeline. Start with [Developer widgets](../developer-widgets.md) for the widget concept.
  - [useKatakit](react/use-katakit.md) and [useKatakitInit](react/use-katakit-init.md): manage a runtime from React.
  - [useObservable](react/use-observable.md) and [useObservableLatest](react/use-observable-latest.md): subscribe to observable values.
  - [KatakitDevTools](react/katakit-dev-tools.md): inspect observables during development.
  - [AudioCaptureControls](react/audio-capture-controls.md), [MicrophoneIndicator](react/microphone-indicator.md), and [TranscriptTurns](react/transcript-turns.md): embed developer widgets.
- [@katakit/transcript-ingestion](plugins/transcript-ingestion.md): build live conversations from supplied text.
- [@katakit/transcription](transcription.md): local speech recognition with Moonshine and Whisper.

For a runnable application, choose a [Starter](../starters/README.md). Its overview explains how a starter differs from a plugin or a feature demo.
