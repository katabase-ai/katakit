---
documentationMaturity:
  level: carefully edited
---

# Developer widgets

Developer widgets are ready-to-render React components for building voice-to-visual applications. They cover common interface elements that many voice-to-visual applications need, either directly in the application or in developer tooling.

Katakit's copyable example demos include local counterparts to these widgets, including when those demos run in the gallery. The widgets exported from `@katakit/react` are available for your own applications.

## Scope

We provide cohesive, reusable widgets for recurring needs in voice-to-visual applications. Each widget comes with useful defaults and a focused set of options, so you can add it to an interface without rebuilding its layout and interactions. See the [React reference](reference/react/README.md) for imports, examples, configuration, and accessibility details.

The collection currently includes:

- [Transcript turns](reference/react/transcript-turns.md) displays completed, current, and provisional conversation text. If you use transcript ingestion, its optional adapter can supply the widget's data.
- [Microphone indicator](reference/react/microphone-indicator.md) displays a host-supplied active state and audio level without acquiring audio.
- [Audio capture controls](reference/react/audio-capture-controls.md) combines host-wired actions, status, and optional errors with passive indicators. Its modes offer direct microphone capture, selection of one source, or independent controls for multiple captured source instances.

This list may grow as new needs emerge. If you have a request, [open a GitHub issue](https://github.com/katabase-ai/katakit/issues/new?template=feature_request.md).

We keep this collection focused rather than building a general-purpose design system. The widgets offer configuration for their intended use cases, but do not aim to support arbitrary styling or markup. When you need full control over presentation, you can build your own view using Katakit’s observables and hooks.

## Architecture decisions

To accomplish these goals, we've made a few architecture decisions about how we implement widgets.

### Widgets are views

Their purpose is to make application data and state easy to see and understand. They display supplied values and pass user actions back through callbacks. We share cohesive views that save developers from rebuilding useful layouts and interactions, rather than exposing their internal buttons and panels as a general-purpose design system.

Configuration covers choices within that view, such as transcript ordering, timestamps, or compact layouts. It does not promise arbitrary control of internal markup or styling.

The application owns resources such as microphone capture, permissions, runtime lifetime, and storage. Removing a widget does not stop the application's capture or runtime.

### Widgets are independent of event sourcing

They accept presentation data without knowing how it was produced or stored. Bindings and adapters connect them to event-sourced applications.

### Widget behavior is reusable independently of presentation

Katakit’s observables and hooks let developers build their own views. The widgets offer a ready-made presentation of that behavior, with default styling and supported configuration options.

The distinction extends beyond reading data: reusable behavior can also include interaction logic such as selection, focus, or navigation. When that behavior warrants a shared API, it can be exposed independently of a widget's markup and styles. Each component's reference documents the APIs available today.

The current widgets bundle their styles inside shadow roots, which isolate their internal styling from the surrounding application. Applications can embed them without adopting the widgets' styling toolchain. The audio widgets inherit supported host color variables; Transcript turns uses a fixed dark palette. See each widget's reference for its presentation options.
