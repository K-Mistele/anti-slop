# Vendored design-control-loop skill

Source: [humanlayer/skills](https://github.com/humanlayer/skills), path
`plugins/design-control-loop/skills/design-control-loop/`, copied at commit
`4d69d20f6e9b57b4fcf0d501ccfb1be961f0f329` (the last commit that changed the skill is
`39fb32786ae7a7cd864cf2c237148c38b1e4db07`).

Copied files:

- `SKILL.md`
- `references/agent-iteration.ts`, `references/agent-runner-templates.md`,
  `references/control-loop-taxonomy.md`, `references/example-control-loop.md`,
  `references/example-skill.md`, `references/memory-template.md`, `references/prompt-template.md`,
  `references/response-template.md`, `references/skill-template.md`, `references/workflow-template.yml`
- The repository's root `LICENSE` (MIT, Copyright (c) 2026 HumanLayer), retained verbatim as `LICENSE`.

The skill is MIT-licensed. Keep `LICENSE` with every redistributed copy.

## Local adaptations

- `SKILL.md` gains one section at the end, "anti-slop: ratcheting a lint rule", which points to this
  repository's `ratchet-anti-slop-rule` skill and `docs/ratchet.md`. Everything above it, and every
  reference file, is byte-for-byte upstream.

`references/agent-iteration.ts` is upstream code for consumers to install in their own CI. anti-slop
does not lint or typecheck it: `pnpm lint` covers `src/` and `tsconfig.json` includes only
`src/**/*.ts`, the same as the other skills' files.

## Updating

Copy the skill directory from an explicit upstream commit, re-apply the section above, compare the
references, and update the commits in this record.
