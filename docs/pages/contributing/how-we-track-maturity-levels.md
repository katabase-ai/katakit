---
maturity:
  level: beta
  notes: Badges currently appear in the local docs viewer; published-site support is still to come.
---

# How we track maturity levels

Documentation maturity tells readers how much confidence to place in a **page**, not whether the feature it describes is stable. A page can describe a stable API while its explanation is still being reviewed. Feature maturity needs a separate rating and badge; these labels do not claim to rate features.

- **Experimental:** An early draft or exploration. Its guidance may change substantially; check the code and ask before relying on it.
- **Beta:** Useful guidance that has not yet completed review. Validate important details against the current implementation.
- **Approved:** Reviewed documentation considered accurate for the current code. It can still need updates as the project changes.
- **Unknown:** No maturity level has been assigned. Do not infer a review status from its absence.

To label an authored page, place a `maturity` object at the start of its Markdown file, before the level-one heading:

```yaml
---
maturity:
  level: beta
  notes: The migration steps still need review against a standalone copy.
---
```

`level` must be `experimental`, `beta`, or `approved`. `notes` is an optional, single-line plain-text explanation available through the info icon in the badge. Omit the entire block if the maturity is not yet known; the viewer displays **Unknown**. The badge label links back to this page. A label reflects review of the documentation, not a promise that an API or feature is production-ready.
