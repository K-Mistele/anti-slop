---
name: ratchet-anti-slop-rule
description: Roll a new or noisy Oxlint rule into a codebase one area at a time. Counts findings per area, keeps new code clean with changed-lines mode, enables the rule only for areas that pass, and runs a gardening loop that fixes a few findings per small pull request. Use when a rule has too many findings to fix in one change, or to clean a rule's findings incrementally.
---

# Ratchet a rule in, one area at a time

The repository's anti-slop copy is usually at `tools/oxlint/anti-slop/` (find it through `jsPlugins` in the Oxlint config). `docs/ratchet.md` in the anti-slop repository explains the approach for humans; this skill is the procedure.

Two rules hold throughout:

- **Never commit a rule's enablement for an area that still has findings.** Pull requests contain fixes; the config change that turns the rule on for an area lands only when that area is clean.
- **Roll in by adding areas, never by excluding them.** Do not turn the rule `"off"` for an area, lower its severity, add `ignorePatterns`, or add disable comments, casts, or other suppressions to make a count go down. The repository's `integrity` check fails those changes.

## 1. Establish the rule and the current state

Identify the rule (for example `anti-slop/no-instanceof`), how the committed config sets it today (absent, `["error", { mode: "changed" }]`, or listed for some areas in `overrides`), and the commands the repository uses to lint, typecheck, and test. Read the rule's documentation or message for how to fix a finding.

Check whether the rule takes a mode: anti-slop's rules, the Jev rules, and the rules of plugins registered through anti-slop's `plugins/` wrappers do; built-in Oxlint rules and `effecttsgo/*` do not.

Complete when the rule, its current configuration, and the validation commands are known.

## 2. Count findings per area

Write `oxlint.ratchet.config.ts` beside the committed config and add its name to `.git/info/exclude` so it is never committed:

```ts
import { defineConfig } from "oxlint";
import base from "./oxlint.config.ts";

export default defineConfig({
  ...base,
  rules: { ...base.rules, "<rule>": "error" },
});
```

For a `.oxlintrc.json` repository, write `oxlint.ratchet.json` instead: `{ "extends": ["./.oxlintrc.json"], "rules": { "<rule>": "error" } }`. Then count:

```sh
ANTI_SLOP_MODE=all oxlint -c oxlint.ratchet.config.ts --format json \
  | node tools/oxlint/anti-slop/ratchet/count.ts --rule <rule>
```

Use the repository's lint wrapper when it has one (for example `effect-tsgo --tsrs-lint oxlint -c oxlint.ratchet.config.ts --format json`). `--depth <n>` changes how many path segments name an area; `--json` gives machine-readable totals. Do not use `oxlint -D <rule>`: the `-A`/`-W`/`-D` flags silently do nothing for JS plugin rules.

Complete when you have the total and the per-area counts, and the temporary config is excluded from git.

## 3. Set up the ratchet (once per rule)

If the user asked to roll the rule in and the committed config does not yet hold it:

- If the rule takes a mode, set it to `["error", { mode: "changed" }]` at the top level, so new and edited lines must pass everywhere.
- For every area whose count is 0, add an override with a plain severity, which replaces the top-level options and checks whole files there:

  ```ts
  overrides: [{ files: ["src/billing/**"], rules: { "<rule>": "error" } }],
  ```

- If the user wants editor visibility before failures, list areas at `"warn"` and raise them to `"error"` when their count is 0. Tell the user that a `"warn"` override replaces the changed-lines error in that area, so new code there only warns until it is raised. Raising passes `integrity`; lowering fails it.

Run the normal lint; it must pass. This change can be its own small pull request.

Complete when the committed config keeps new code clean and enables the rule only for clean areas, and the lint passes.

## 4. Gardening loop: one iteration

Run one iteration per pull request. Open pull requests only when the user asked for them, and keep at most one open loop pull request unless the user says otherwise.

1. Start a branch from the default branch.
2. Pick the work: **N findings in one area** (default 10, or what the user set). Prefer the area with the fewest findings, so it can be enabled soonest, unless the user named an area. List them:

   ```sh
   ANTI_SLOP_MODE=all oxlint -c oxlint.ratchet.config.ts --format json \
     | node tools/oxlint/anti-slop/ratchet/count.ts --rule <rule> --area <area> --list <N>
   ```

3. Fix only those findings, each at its cause as the rule's message describes. Keep behavior the same and keep unrelated code untouched.
4. Run the repository's lint, typecheck, and tests. Fix what the change broke.
5. Count the area again. If it is 0, add the area to the clean-area override in the committed config (or raise it from `"warn"` to `"error"`), and run the lint again.
6. Confirm `git status` and the diff contain only the fixes and, after step 5, that config change, and that `oxlint.ratchet.config.ts` is not staged.
7. Commit, and open the pull request if the user asked. Its description lists the area, the findings fixed, the count before and after, and whether the area is now enabled.

Complete when the branch holds only fixes (plus the enablement of a now-clean area), validation passes, and the counts are reported.

## 5. Finish the rule

When the total count is 0, set the top-level entry to a plain `"error"` (dropping `mode`), remove the rule from the clean-area override, run the lint, and delete `oxlint.ratchet.config.ts` and its `.git/info/exclude` entry.

Complete when the rule is a plain error everywhere and the lint passes.

## Scheduling the loop

To run step 4 on a schedule (a sensor, a controller, and an agent as the actuator, with a one-open-PR limit and a memory file for reviewer feedback), use the `design-control-loop` skill: `count.ts --json` is the sensor, the area and N choice is the controller, this skill is the actuator's procedure, and changed-lines mode with the clean-area override is the dampener.
