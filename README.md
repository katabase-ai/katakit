# Katakit

> [!NOTE]
> <img src=".github/assets/seed.png" alt="A golden seed sprouting three green leaves" width="160" align="right" />
>
> This project is a seed.
>
> It contains a small sample of the experiments and prototypes we’ve been working on at [Katabase](https://katabase.com). The repo today is new---we'll be adding to it quickly over the next few months, so be sure to check back if you're interested in this space.
>
> There’s a lot more we’d love to share, and we’d appreciate your help shaping what comes next.
>
> - Request a [feature](https://github.com/katabase-ai/katakit/issues/new?template=feature_request.md), propose an [integration](https://github.com/katabase-ai/katakit/issues/new?template=integration_proposal.md), or report a [bug](https://github.com/katabase-ai/katakit/issues/new?template=bug_report.md)
> - Make a [contribution](CONTRIBUTING.md)
> - Get in touch with us [directly](mailto:katakit@katabase.com)
>
> We're excited to see what you build!
>
> \- The Katabase team (Abe and Jude)

[![Join us on Discord](https://img.shields.io/badge/Join_us_on_Discord-5865F2?style=flat&logo=discord&logoColor=white)](https://discord.gg/GGYkXGZeTf)
---

Katakit is an open-source TypeScript developer kit for building voice-to-visual UI: interfaces
that take part in a conversation. Turn spoken words into something people can see, play with,
and shape together.

Compose typed plugins for live state, actions, and asynchronous work, independently of your UI
framework. Build around typed event history, connect speech recognition and conversation turns,
and add persistence through your own storage.

[Quickstart](https://katabase.com/docs) · [Demos](https://katabase.com/gallery) ·
[Starters](https://katabase.com/docs/starters) · [Documentation](https://katabase.com/docs/reference)

We're sharing an early collection of patterns and examples from our work on **voice-to-visual
interfaces**. The packages are available on npm; the copyable demos and starters
install those packages directly.

## Why Katakit?

When people talk and AI participates visually, a conversation can become a shared outline,
diagram, or plan. Building that interaction means connecting changing inputs, application
behavior, and a responsive UI. Katakit gives you composable foundations for exploring it:

- **Compose behavior.** Combine plugins for your application's state, actions, and asynchronous work.
- **Connect your own inputs and UI.** Use speech, supplied text, or another source, and render the
  result in the interface that fits your application.
- **Keep history explicit.** Use validated events to drive application state, and add persistent
  storage when you need it.

Plugins expose RxJS **observables**, callable **methods**, and reactive **effects**. Applications
own their UI, input sources, model connections, and storage. The same runtime can support a
voice-driven interface, a chat interaction, or another responsive application.

Read [Why Katakit?](https://katabase.com/docs/why-katakit) for the motivation and the questions we're exploring.

## A small example

Record a message and observe it through the runtime's built-in event log:

```ts
import { EventLogPlugin, makeKatakit } from '@katakit/core';

const kit = makeKatakit({ plugins: [] }).start();
const { events$ } = kit.getObservables(EventLogPlugin);
const { emitEvent } = kit.getMethods(EventLogPlugin);

const subscription = events$.subscribe(event => {
  console.log(event.text);
});

emitEvent({ type: 'message', text: 'Let’s map the next steps.' });
console.log(events$.getAll().length); // 1

subscription.unsubscribe();
kit.stop();
```

The subscription logs `Let’s map the next steps.`; the recorded message includes its sequence number and timestamp.
New subscribers receive recorded events before subsequent live events. Plugins can derive
application state from this history; saving it across visits requires a storage connection.

For live speech, connect the [Moonshine adapter's](https://katabase.com/docs/reference/transcription#moonshine)
`segment` and `provisionalSegment` events to the ingestion methods. Keep those listeners
attached through `await adapter.stop()` before stopping Katakit. The [React web starter](https://katabase.com/docs/starters/react-web)
includes recognition, model assets, microphone controls, UI, and cleanup. The
[conversation bingo demo](https://katabase.com/gallery/bingo) adds a custom plugin that turns recognized
phrases into changes on a game board.

## Try Katakit

- **Explore a demo:** open the [gallery](https://katabase.com/gallery) to try local transcription,
  conversation bingo, structured notes, and [Word rush](examples/demos/word-rush/README.md).
  Transcription runs locally; structured notes and open-ended answer judging use a model connection.
  Each example links to its source and setup.
- **Start an application:** copy the [React web starter](examples/starters/react-web/README.md),
  then follow its install and run instructions. First use downloads a speech model; no paid
  speech account is needed.

The [starter catalog](https://katabase.com/docs/starters) also covers Electron, Chrome extensions,
experimental Obsidian desktop integration, and a work-in-progress MCP App. Each guide records
platform setup, permissions, and current verification.

## Packages and plugins

| Package                                                                                           | Role            | What it's for                                                                           |
| ------------------------------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------- |
| [@katakit/core](https://katabase.com/docs/reference/core)                                         | Runtime         | Compose event-sourced plugins for responsive applications.                              |
| [@katakit/transcript-ingestion](https://katabase.com/docs/reference/plugins/transcript-ingestion) | Core plugin     | Turn incoming text into a conversation that can power live experiences.                 |
| [@katakit/persistence](https://katabase.com/docs/reference/plugins/persistence)                   | Core plugin     | Preserve events so your application can rebuild its state.                              |
| [@katakit/transcription](https://katabase.com/docs/reference/transcription)                       | Utility         | Connect local streaming models to application inputs, starting with speech recognition. |
| [@katakit/react](https://katabase.com/docs/reference/react)                                       | React dev tools | Start a runtime from React and inspect observable activity with DevTools.               |

The transcription utility works independently of the plugin runtime. Add persistent storage
through your own adapter when you need events to survive a reload.
React applications render runtime observables with [Katakit's observable hooks](https://katabase.com/docs/reference/react#react-integration-hooks).

## Documentation

- [Quickstart](https://katabase.com/docs) — build from a starter with your coding agent.
- [Tutorial](https://katabase.com/docs/concepts) — build an event-driven message list, add a plugin, and save its history.
- [@katakit/react](https://katabase.com/docs/reference/react) — runtime and observable hooks, DevTools, and reusable widgets.
- [Transcription](https://katabase.com/docs/reference/transcription) — configure recognition and its resources.
- [Reference](https://katabase.com/docs/reference) — explore the reusable building blocks and API guidance.

## Contributing

Try an example, adapt it to something you care about, and share what you build or
where the pieces get in your way through [GitHub issues](https://github.com/katabase-ai/katakit/issues).
See [Contributing](CONTRIBUTING.md) for ways to help and how to get started.

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
