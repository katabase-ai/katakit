# Anatomy of a Katakit App

In order to do anything interesting, a Katakit app must connect a stream of inputs to application behavior and present the evolving state back to the user in a way that's useful and interesting. This page describes the parts that
usually do that work, the interfaces between them, and the state and resources
each part owns. It describes responsibilities, not required filenames, React
components, or a prescribed number of plugins. [Example demos](../contributing/example-demos.md)
covers how demos are copied, developed, and published.

## Parts of an Application

The diagram shows how an application starter brings together inputs, a view,
plugins within a Katakit runtime, and external services. Its arrows trace how
inputs reach application behavior and how results reach the user; not every
application needs every part shown.

![Architecture diagram of a Katakit app: the application starter connects inputs and a view to plugins in the runtime, with optional operations, output, and persistence paths.](/images/anatomy-of-a-katakit-app.png)

The parts below are a quick guide to responsibilities. The sections that follow
explain their connections and boundaries.

- **Application starter.** Sets up the application, connects its parts, and
  supplies capabilities for its application type (such as React, Electron,
  Chrome extension, or Obsidian). It does not define the application's business
  logic.
- **Katakit runtime.** Runs the application's plugins and manages its
  event-sourced history through the built-in event log.
- **Input plugin(s).** Accept inputs from sources such as a microphone, tab
  audio, or screen capture and record accepted inputs as discrete events.
  They expose those inputs for application behavior to use.
- **Application plugin.** Implements the application's behavior through methods,
  effects, and observables. A complex application may split this role across
  multiple feature plugins.
- **Operations.** [TBD: purpose, interface, and responsibilities.]
- **Output plugin(s).** Deliver application results to outputs beyond the view.
  [Specific interface and responsibilities TBD.]
- **Persistence plugin.** Writes recorded events to application-owned storage
  so the application can recover its history later. Not every app needs it.
- **View.** Presents application results and lets the user take action. It
  covers what many applications call the UI, without assuming a point-and-click
  visual interface with a screen, mouse, and keyboard.

### Application starter

The starter provides the application-type-specific setup and connects the
runtime, inputs, view, and any external services the application uses. For
example, it can arrange microphone capture or a model connection, while
keeping permissions, credentials, and resource cleanup with the application
rather than its feature rules. Credentials and gallery-only controls do not
become application-plugin inputs. The starter registers and configures the
plugins the app needs; it does not have to be a single entry-point file.

The gallery is another application that embeds the same feature, not another
implementation of its rules. Its gallery-owned adapter connects shared services
and controls to the demo instead of using the standalone starter. The gallery
may import demo source, but a copyable demo does not import gallery code. The
[Gallery guide](../contributing/gallery.md) explains that boundary; the
[example contributor rules](https://github.com/katabase-ai/katakit/blob/main/examples/demos/AGENTS.md)
cover placement and copyability.

### Katakit runtime

The starter creates a runtime with the application's configured plugins. Core
includes the `EventLogPlugin`, which records accepted facts as events; it is
omitted from the diagram for clarity. The running runtime makes plugin methods
and observables available to the rest of the application and subscribes to
plugin effects. The application starts it when live work is eligible and stops
it when that session ends. Register dependencies before their consumers so
reverse-order shutdown leaves them available during cleanup. See the
[core reference](../reference/core.md#makekatakit) for construction and
[ownership and shutdown](../reference/core.md#ownership-and-shutdown) for the
lifecycle.

### Input plugin(s)

The application supplies data from external sources to an input plugin's
methods. Source-specific capture and callbacks stay outside the plugin: for
example, the [transcript ingestion plugin](../reference/plugins/transcript-ingestion.md)
accepts utterances rather than microphone audio or browser callback objects.
It records accepted utterances as events and exposes transcript observables
that an application plugin can consume. A view action can also go directly to
an application plugin's method without passing through an input plugin.

[For a continuous source such as audio or screen capture, what processed input
counts as one accepted event?]

### Application plugin

The application plugin consumes input-plugin observables or accepts user actions
through its methods. It decides what those inputs mean for the application;
source callbacks and the view do not separately update its content. Methods
can validate an action and record an accepted decision as an event. Effects
react to new stream values and can initiate live work; accepted results are
recorded before they are used to derive replayable content. Observables can
expose individual events or projections, such as a board derived from event
history, for the view and other consumers. See the
[plugin walkthrough](plugins.md) for methods, effects, and
observables, and [event-sourcing design](../event-sourcing/designing.md#choose-facts-that-preserve-meaning)
for choosing events. More complex applications can distribute these
responsibilities among feature plugins rather than putting every rule in one.

### Operations

[TBD: define how operations connect application behavior to external work and
which responsibilities belong here. The diagram shows model calls and logs or
traces as possible connections, not a settled interface. A model-backed app
needs a boundary between its admitted connection and the application plugin's
request and result-acceptance logic; where that boundary belongs remains to be
designed.]

### Output plugin(s)

The diagram shows application results reaching outputs through output plugins
rather than through the view. [Specific interface and responsibilities TBD.]

### Persistence plugin

The persistence plugin subscribes to the runtime's built-in event log, not to
an application plugin's observables. The application supplies a batch writer
for its storage and loads and validates any recorded history before constructing
the runtime. Register persistence before other supplied plugins so it remains
available when they record events during shutdown. See the
[persistence reference](../reference/plugins/persistence.md) for its writer,
restoration, and shutdown behavior.

### View

The view consumes observables from the application plugin to present results.
For a visual application, that may be a React UI; a view need not assume a
screen, mouse, and keyboard. User actions that change application content go
to the application plugin's methods, while capture or session controls go to
their application-level owner. The view may combine projected content with
temporary display status, but it does not maintain another writable copy of
that content. These connections do not require a callback-heavy view or a
separate controller that mirrors every observable. React views can use
`useObservableLatest` for a current projected value or `useObservable` for
deliveries since subscription; see the
[React reference](../reference/react/README.md#observable-message-history).

## Ownership

### Application content and temporary state

The event log is the authority for accepted application facts. Feature
projections derive content from those facts; a React setter, mutable object,
or writable subject must not independently update the same board, notes, or
other replayable content. Record a generated ID, chosen target, deadline, or
accepted model result before using it to derive content, so the same history
reconstructs the same result. An input plugin may also record its accepted
facts in the log; a feature should not create a second history for them.

Not every changing value is application content. A capture handle, pending
request, permission status, or display countdown has a live owner and may be
temporary. A view can combine such status with projected content without
becoming another writer of that content. Whether a particular input revision
must be recorded depends on the application and input plugin; do not infer its
durability just from how often the screen updates. The
[event-sourcing design guide](../event-sourcing/designing.md#give-each-value-one-authority)
explains that distinction in detail.

### Live resources and sessions

Give each live resource an owner and a lifetime. A _session_ is the history
whose content belongs together; it may span one or several user interactions.
The application outside the runtime owns microphone capture and external
connections. A feature plugin cleans up work it starts through its `[START]`
cleanup; a view releases its subscriptions and display timers. A runtime's
session boundary may differ from the input resource's: a new game can get a
fresh runtime while the microphone remains available for the next game. A
demo with pending model work also specifies what happens to that work on a
new session, disconnection, or shutdown.

The runtime owner coordinates shutdown with the input owner: input destined
for an outgoing runtime must stop or drain before that runtime is stopped.
Existing events can reconstruct content without reacquiring live resources or
repeating decisions; any resumption of unfinished work is a separate, explicit
live action. The [implementation standards](../event-sourcing/implementation-standards.md)
give the shutdown and replay checks. Each demo's local guide describes its own
session boundary and manual verification.
