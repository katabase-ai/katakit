# How we track maturity levels

Documentation maturity tells readers how much confidence to place in a **page**, not whether the feature or starter it describes is stable. A page can describe a stable API while its explanation is still being reviewed.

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

`level` must be `pure vibes`, `reviewed`, or `carefully edited`. `notes` is an optional, single-line plain-text explanation shown at the bottom of the badge's card. Omit the entire block until a page needs an explicit level or note; the viewer displays **Pure vibes** by default. Hover over a badge to read what its level means and find a link to this guide; you can also click it, including on touch devices or with a keyboard. The badge itself shows only the level; its icon and card identify what is being rated. A documentation label reflects work on the page, not a promise that an API or feature is production-ready. Badges currently appear only in the local viewer, not on the published website.

## Feature and starter maturity

A second, independent badge rates the named capability or copyable starter—not the quality of the page. It appears only when that subject's canonical page declares `subjectMaturity`. For example, the [Core reference](../reference/core.md) rates the runtime and its built-in event log together; each [application starter](../starters/README.md) guide rates its own starter, not the stability of every Katakit API it uses. Tutorials and reference pages for individual symbols do not inherit these ratings.

```yaml
---
subjectMaturity:
  kind: feature
  level: unknown
---
```

Use `kind: feature` for a capability or `kind: starter` for a copyable starter. Levels are:

- **Experimental:** The subject is work in progress; expect significant changes or unverified paths.
- **Beta:** The subject is usable but its behavior or integration contract may still change.
- **Stable:** The subject has a supported contract and documented limitations. Stable does not mean bug-free or permanently unchanged.
- **Unknown:** No product-maturity assessment has been made. This must be explicit on an eligible page; an absent `subjectMaturity` field shows no second badge.

The optional, single-line `notes` field explains specific uncertainty or limitations in a separate bottom section of the subject badge's card. The card also links to this guide. Give a subject one canonical rated page and link to it elsewhere rather than copying its rating to multiple pages. This prevents contradictory labels without maintaining a separate inventory. Do not infer a rating from a passing build or from the documentation-maturity label. The local viewer displays both badges; published-site support still requires a website integration.
