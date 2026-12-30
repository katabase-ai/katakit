---
documentationMaturity:
  level: reviewed
---

# Packaging and environments

Katakit demos should be easy to run on your own and easy to try in the gallery.
This guide explains what we support at each stage, from local development
through publication.

## Requirements

- A demo remains independently copyable and runnable without the gallery or
  private website code. Its standalone entry point owns its local model setup.
- The gallery can compose the same demo while supplying its own model connection.
  Deployed public gallery visitors use our model proxy rather than bringing a key.
- Local development should work with a developer's own key, without requiring
  access to the deployed model proxy. We do not admit localhost to that proxy.
- Development, CI, deployed previews, and production should each have a clear
  way to configure or verify the model-dependent parts that apply there.

## Terminology

- **Packaging:** How a demo runs. We support two options:
  - **Standalone demo:** an independently copyable application.
  - **Gallery:** composes demos and supplies shared connections. It is an
    alternative to standalone packaging, not a "standalone gallery."
- **Environment:** The stage in which a demo runs. We support four stages:
  - **Local development:** a local dev server.
  - **CI:** builds and tests code and may deploy a preview, but does not run
    a demo's live model interaction.
  - **Preview:** a deployed gallery PR preview, not Vite's `pnpm preview` or
    the gallery header's **Public preview** toggle.
  - **Production:** the public gallery hosted by the consuming website.
- **Remote-model connection:** How a demo reaches a remote model. We support
  two options:
  - **Model proxy:** admits eligible deployed gallery requests and keeps
    provider credentials on its server.
  - **BYOK** ("bring your own key"): uses a developer's credentials, whether
    supplied to a local server or directly to a browser. OpenRouter and
    custom endpoints are BYOK destinations, not additional connection options.

## Supported alternatives

| Packaging       | Local development | CI                                          | Preview                             | Production  |
| --------------- | ----------------- | ------------------------------------------- | ----------------------------------- | ----------- |
| Standalone demo | BYOK              | No live model required; build and test only | N/A                                 | N/A         |
| Gallery         | BYOK              | Build, test, and proxy access checks only   | Model proxy; BYOK in developer mode | Model proxy |

**N/A** means we do not provide a standalone preview or production deployment.
Someone who copies a standalone demo can host their own application; that is
not one of the deployments in this table. CI's entries describe verification,
not a third connection type: controlled tests use synthetic responses, and
the gallery PR workflow checks preview proxy access without creating a
session or making a paid model request. A live model request needs a running
demo and is checked separately in a browser.

On a deployed gallery PR preview, the proxy is the default connection.
Developer mode additionally offers BYOK; switching the header to **Public
preview** ignores the saved developer key and uses the proxy. The public
production gallery uses the proxy supplied by its consuming website. The
preview connection requires the exact approved HTTPS origin; configuring
its URL locally does not enable localhost access. See
[managed preview inference](https://github.com/katabase-ai/katakit/blob/main/.github/PREVIEWS.md#managed-inference-for-every-gallery-pr-preview)
for the deployment and CI checks.

## Supplying a local key

Place an ignored `.env.local` in the application directory whose Vite dev
server you start, or give that server the same variables through its launching
shell. A repository-root `.env.local` is not shared automatically with the
gallery and standalone Vite roots. Each worktree has its own local files;
an external environment source can supply variables across worktrees.
Never commit credentials.

### Gallery

For the local gallery, set `OPENROUTER_API_KEY` in `internal/gallery/.env.local` or
the environment of `pnpm -F @katakit/gallery-dev dev`:

```dotenv
OPENROUTER_API_KEY=your-key
```

The optional `OPENROUTER_MODEL` and `OPENROUTER_ENDPOINT` override the
server's defaults. In developer mode, **Configure models → Server environment**
uses this local Vite middleware. Restart the dev server after changing its
environment. The server attaches the key to chat-completion requests; it
does not send the key to the browser. This connection does **not** supply
Word Rush's separate decision operation.

As an alternative, **Configure models → OpenRouter · My API key** saves a
developer key in that browser's local storage and sends requests directly
to OpenRouter. **Advanced** accepts a custom chat-completions endpoint;
the endpoint must support browser CORS and the required request format.
Only the default OpenRouter endpoint supplies Word Rush's decision
connection through this browser-key path. Public preview and public builds
ignore developer keys. See the [gallery's local inference setup](https://github.com/katabase-ai/katakit/blob/main/internal/gallery/README.md#local-inference-from-an-environment-variable)
and [developer operation setup](https://github.com/katabase-ai/katakit/blob/main/internal/gallery/README.md#developer-operation-setup)
for the full behavior.

### Standalone demos

For a standalone demo, put its variables in the Vite root you run:
`internal/examples/demos/<name>/.env.local` for an editable development demo,
`examples/demos/<name>/.env.local` for a public snapshot in this checkout, or
`.env.local` at the root of an independent copy. You can instead pass the
variables through the environment that launches its Vite server:

| Demo             | Required remote-model settings                                                                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Structured Notes | `VITE_NOTES_ENDPOINT`, `VITE_NOTES_CREDENTIAL`                                                                                                                                                                                             |
| List Extraction  | `VITE_EXTRACTION_ENDPOINT`, `VITE_EXTRACTION_CREDENTIAL`                                                                                                                                                                                   |
| Word Rush        | `VITE_WORD_RUSH_ENDPOINT`, `VITE_WORD_RUSH_MODEL`, `VITE_WORD_RUSH_DECISION_ENDPOINT`, `VITE_WORD_RUSH_DECISION_MODEL`; optional separate `VITE_WORD_RUSH_CREDENTIAL` and `VITE_WORD_RUSH_DECISION_CREDENTIAL` for authenticated endpoints |

Notes and List Extraction need a browser-accessible chat-completions endpoint
with JSON-schema support. Word Rush also needs a compatible decision
endpoint: a custom chat endpoint alone cannot start a round. See each
demo's setup instructions for its exact model and protocol requirements:
[Notes](https://github.com/katabase-ai/katakit/blob/main/examples/demos/notes/AGENTS.md),
[List Extraction](https://github.com/katabase-ai/katakit/blob/main/examples/demos/list-extraction/AGENTS.md),
and [Word Rush](https://github.com/katabase-ai/katakit/blob/main/examples/demos/word-rush/AGENTS.md).

Unlike the gallery's server-environment key, standalone `VITE_*` values
are exposed to the browser even when supplied by a shell instead of a file.
Use personal credentials only for local development. A public integration
must provide its own admitted connection and keep provider credentials
server-side; changing a standalone `.env.local` does not configure the
gallery or its deployed proxy.

For how demos and the gallery share code, see [Example demos](example-demos.md)
and [Gallery](gallery.md).
