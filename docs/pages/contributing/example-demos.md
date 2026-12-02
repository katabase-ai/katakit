# Example demos

Example demos are complete applications that show Katakit features in use. This
page explains how we make them available, develop and publish them, and reuse
code between them.

## Packaging demos for deployment

We keep each demo independently copyable so someone can run and adapt it without
taking the rest of this repository along. The same demo can run on its own or
inside a gallery that presents it alongside other demos:

- **Standalone.** Each demo owns its feature behavior, application state, UI,
  assets, setup, and connections to input and models. A copied directory installs
  published package versions without importing a sibling demo, the gallery, or
  private repository code. Someone can change it without learning how we host
  the collection. The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
  explains how to copy and check a demo; each demo's README covers its setup.

- **In the gallery.** The [Gallery](gallery.md) imports demo source and supplies
  shared hosting and gallery-specific connections. Demos never import gallery or
  website code, so the same application can run alone or in a shared host without
  taking that host along in a standalone copy. The Gallery page explains how the
  host composes, publishes, and switches between demos.

These are hosting choices, not separate implementations of the feature. Which
version of a demo each host uses is a separate question.

## Development and published versions

### Current state

`internal/examples/demos/` holds editable demos; `examples/demos/` holds public
copies. Both are private workspace packages with distinct names. Workspace linking
uses local Katakit libraries, but a copied demo installs the versions declared in
its manifest from npm. A workspace build cannot prove that the copy works with
those published versions.

Standalone copy checks use freshly packed local libraries outside the workspace.
After a package release, we update example dependencies in a reviewed follow-up
and verify against npm. The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
owns the copy checks; the [release guide](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md)
owns package publication and version updates.

### Split directories and promotion

The demo directories are now separate:

```text
internal/
  examples/demos/<name>/   editable development authority
examples/
  demos/<name>/            reviewed, independently copyable public snapshot
  starters/                unchanged; no second starter tree
gallery/                   one host, selecting development or public demos
```

- **Development:** Maintainers edit internal demos against local packages without
  changing the copies visitors download. The two trees need not match.
- **Copying:** `pnpm demos:promote <name>` previews additions, updates and removals;
  `--write` copies a committed development demo into its public directory. Review
  and commit the resulting public diff separately. The tool excludes credentials
  and generated output and preserves the public copy's distinct private package name.
- **Release gate remains future work:** The copy tool does not verify npm versions
  or record source-revision and version provenance. The initial public copies still
  use APIs absent from published `@katakit/react@0.2.0`; do not claim that they are
  npm-verified until compatible packages are released and clean copies pass.
- **Gallery and website:** Local gallery development uses development demos;
  normal builds and standalone gallery copies use public copies. A website still chooses
  demos from a pinned Katakit revision, so promotion will not update it
  automatically. Public source links and copy commands will point to the promoted
  snapshots at the revision the website adopts.

The [copy-maintenance proposal](https://github.com/katabase-ai/katakit/issues/21#issuecomment-7322251430)
describes additional release-time checks and provenance that remain unimplemented.

## Reusing code across demos

Inside the gallery, demos appear side by side and often use the same kinds of
components, widgets, and styles. Outside the gallery, each demo must stand alone,
and the person who copies it must be free to change its code and styling. This
creates a tension: we need to maintain common code across demos without making
a copied demo depend on the gallery or files outside its own directory.

The reuse approach must satisfy these requirements:

- A person can copy any demo with `degit`, then install and run it outside the
  Katakit checkout without files from another demo or the gallery.
- A person who copies a demo can change its components, widgets, and styles
  without changing another demo.
- Files we deliberately share across demos can be kept identical and checked
  for drift.
- A demo can be published in the gallery without changing its standalone
  application.
- A demo never depends on gallery-specific code.

Some common ways to share code do not work for independently copyable
demos. Importing from a sibling demo or using symlinks would make a standalone
copy depend on the checkout's layout. A shared UI package would add a dependency
for code the recipient should be able to edit locally.

Instead, we copy deliberately shared files into each demo and provide utility
scripts to check that those copies stay in sync. At present, those scripts operate
only on whole files: we do not generate them from templates or rewrite parts of
them.

That leaves us with three types of code:

- **Demo code** stays in the owning demo, including components that merely look
  similar to another demo's. A standalone demo cannot import files from a sibling
  directory.
- **Shared files** live as ordinary local files in each demo. Canonical sources
  under `scripts/standalone-ui/` are copied into development demos, with a read-only
  drift check. Public copies change only through promotion.
- **Gallery code** stays in `gallery/`, which can import demos but is not imported
  by them. A standalone gallery copy carries the demo sources and styles it
  composes as regular files.

The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
owns the current sync and check commands.

### Proposed changes

We plan to move canonical whole-file sources to `internal/example-files/` and
give each source an explicit manifest of authorized development-demo destinations.
The read-only check will detect missing or changed copies; synchronization will
update only those destinations, never public snapshots between promotions. The
manifest will reject escaping paths, symlinks, duplicate destinations, and targets
outside development demos. We will adapt the existing sync rather than create a
second mechanism.

The manifest will not automatically enroll similar-looking files. The workflow
will preserve whole-file copying, without templating, partial-file rewriting,
or scaffolding new demos. The directory split is implemented; manifest-driven
sync is not.
