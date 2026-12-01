# Contributing

Katakit separates reusable libraries, complete applications, the gallery that hosts
those applications, and tooling that builds and checks them. Choose the part you
want to change, then follow its own guidance. Start with the
[contributor guide](https://github.com/katabase-ai/katakit/blob/main/CONTRIBUTING.md)
for setup, choosing a task, checks, and pull requests.

- **Public libraries (`pkgs/`):** reusable `@katakit/*` packages. The
  [development reference](https://github.com/katabase-ai/katakit/blob/main/DEVELOPMENT.md)
  covers package placement, public imports, and checks; follow the package's own README
  and contributor instructions for a specific library.
- **Feature demos (`examples/demos/`):** independently runnable applications that can
  also appear in the gallery. [Feature demo architecture](example-architecture.md)
  explains why they remain copyable, how shared files are maintained, and how
  development relates to published versions. The
  [example copy workflow](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
  has the commands for copying and checking them.
- **Gallery (`gallery/`):** a host that composes demo source and supplies shared
  services. [Authoring and hosting gallery demos](gallery.md) covers the catalogue,
  adapters, input ownership, and verification when changing the gallery.
- **Application starters (`examples/starters/`):** independent projects for specific
  platforms. The [starter contributor guide](https://github.com/katabase-ai/katakit/blob/main/examples/starters/README.md)
  covers copyability, setup, and platform verification.
- **Internal tooling and assets (`internal/`, `scripts/`):** repository-only build
  tools, CSS, and maintenance commands. The
  [development reference](https://github.com/katabase-ai/katakit/blob/main/DEVELOPMENT.md)
  explains where they belong and how they differ from public packages.
- **Documentation (`docs/`):** authored guides and generated API reference. The
  [docs editing instructions](https://github.com/katabase-ai/katakit/blob/main/docs/AGENTS.md)
  cover page placement, navigation, and checks; the
  [style guide](style-guide.md) covers voice and structure.

For publishing packages and updating examples afterward, use the
[release guide](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md).
For deployed docs and gallery previews, use the
[preview guide](https://github.com/katabase-ai/katakit/blob/main/.github/PREVIEWS.md).

Repository links open the guidance on `main`. When working on another revision,
follow the instructions in that checkout, including the `AGENTS.md` files in the
directories you change. Individual example READMEs contain their exact install and run commands.
