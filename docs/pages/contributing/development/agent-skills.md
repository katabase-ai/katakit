# Agent skills

Katakit has agent skills for recurring work that needs more than a command: they guide
design choices, implementation, and verification. They are not pnpm scripts. Read the
relevant skill when taking on one of these tasks; its `SKILL.md` owns the procedure,
while the [Scripts and Commands](scripts-and-commands.md) page lists commands you can
run directly. Use the skill from your checkout so its instructions match the code
you're changing.

- [Create or revise an application starter](https://github.com/katabase-ai/katakit/blob/main/.agents/skills/application-starter/SKILL.md)
  — design a copyable platform starter and its guide, and verify the platform workflow.
- [Design a new feature demo](https://github.com/katabase-ai/katakit/blob/main/.agents/skills/create-new-demo/SKILL.md)
  — establish the demo's purpose and make its interaction teach that purpose.
- [Design or migrate an event-sourced application](https://github.com/katabase-ai/katakit/blob/main/.agents/skills/event-sourced-application/SKILL.md)
  — model events and projections and check replay-safe effects.
- [Review a PR adversarially](https://github.com/katabase-ai/katakit/blob/main/.agents/skills/adversarial-review/SKILL.md)
  — assess a change independently, test material claims, and report actionable findings.
- [Write code standards](https://github.com/katabase-ai/katakit/blob/main/.agents/skills/write-code-standards/SKILL.md)
  — turn evidence into scoped rules with grounded rationale and self-contained examples.
- [Prepare a package release](https://github.com/katabase-ai/katakit/blob/main/.agents/skills/release/SKILL.md)
  — propose versions and changelogs, then prepare a release PR after agreement.
- [Update examples after a release](https://github.com/katabase-ai/katakit/blob/main/.agents/skills/update-examples/SKILL.md)
  — promote editable demos and verify independent installs against npm.
- [Promote the gallery](https://github.com/katabase-ai/katakit/blob/main/.agents/skills/promote-gallery/SKILL.md)
  — freeze the selected public demos and host, verify the independent copy and prepare website adoption.

Scoped `AGENTS.md` files hold the rules for an area of the repository; skills describe
how to carry out a particular kind of work. Follow both when they apply.
