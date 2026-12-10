# How we track maturity levels

Documentation maturity tells readers how much confidence to place in a **page**, not whether the feature it describes is stable. A page can describe a stable API while its explanation is still being reviewed. Feature maturity needs a separate rating and badge; these labels do not claim to rate features.

- **Pure vibes:** The default for every unlabeled page. No review is claimed; check important details against the current implementation.
- **Reviewed:** Someone checked the page's claims and examples against the current implementation. It may still need a careful editing pass.
- **Carefully edited:** The page was reviewed for technical accuracy and edited for clarity, structure, and completeness. It can still need updates as the project changes.

To label an authored page, place a `maturity` object at the start of its Markdown file, before the level-one heading:

```yaml
---
maturity:
  level: reviewed
  notes: The migration steps were checked against the code, but not in a standalone copy.
---
```

`level` must be `pure vibes`, `reviewed`, or `carefully edited`. `notes` is an optional, single-line plain-text explanation available through the info icon in the badge. Omit the entire block until a page needs an explicit level or note; the viewer displays **Pure vibes** by default. The badge label links back to this page. A label reflects work on the documentation, not a promise that an API or feature is production-ready. Badges currently appear only in the local viewer, not on the published website.
