# Ratcheting a rule in, one area at a time

A new rule can have hundreds or thousands of findings in an existing codebase. Fixing them in one
change is unreviewable, and turning the rule on everywhere at once blocks every branch. Roll it in
instead:

1. Keep new code clean everywhere with [changed-lines mode](./modes.md).
2. Turn the rule on for whole files only in areas that already pass, and widen that list as areas
   are cleaned.
3. Clean the remaining areas in small pull requests, by hand or with an agent loop, and count what
   is left per area so you know when an area, and finally the whole codebase, is done.

The examples use `anti-slop/no-instanceof`; any rule that takes a mode works the same way. They
were tested with oxlint 1.96.0.

## Count first

Measure before choosing a plan. Write a temporary config that turns the rule on everywhere, and keep
it out of commits (add it to `.git/info/exclude`):

```ts
// oxlint.ratchet.config.ts: never committed
import { defineConfig } from "oxlint";
import base from "./oxlint.config.ts";

export default defineConfig({
  ...base,
  rules: { ...base.rules, "anti-slop/no-instanceof": "error" },
});
```

With `.oxlintrc.json`, the same file is JSON that extends the committed config:

```json
{
  "extends": ["./.oxlintrc.json"],
  "rules": { "anti-slop/no-instanceof": "error" }
}
```

Pipe oxlint's JSON report into `ratchet/count.ts`:

```sh
ANTI_SLOP_MODE=all oxlint -c oxlint.ratchet.config.ts --format json \
  | node tools/oxlint/anti-slop/ratchet/count.ts --rule anti-slop/no-instanceof
```

```text
anti-slop(no-instanceof): 8 finding(s) in 3 area(s)
     5  src/legacy
     2  src/billing
     1  src/users
```

- An area is the first two path segments by default; `--depth 1` groups by top-level directory,
  `--depth 3` by package in a monorepo.
- `--area src/legacy --list 10` prints the first ten findings in that area as
  `file:line:column rule`, in file order.
- `--json` prints `{ total, rules: { <rule>: { total, areas } } }` for scripts. Without `--rule`,
  every rule in the report is counted.
- `ANTI_SLOP_MODE=all` makes rules set to `mode: "changed"` check every line, so the count is the
  real total, not just the branch's changes.
- Effect repositories run the same command through the wrapper:
  `effect-tsgo --tsrs-lint oxlint -c oxlint.ratchet.config.ts --format json`.
- Overrides in the committed config still apply, so a rule your config turns off for tests stays
  off in the count.

Oxlint's `-A`, `-W`, and `-D` flags do not work here: they apply to built-in rules only, and on a JS
plugin rule such as `anti-slop/no-instanceof` they silently do nothing. Use the temporary config.

## Keep new code clean everywhere

Set the rule to `mode: "changed"` in the committed config. New and edited lines must pass;
untouched old lines are not reported:

```ts
rules: {
  "anti-slop/no-instanceof": ["error", { mode: "changed" }],
},
```

This is the default ratchet: the count can only go down. It works for anti-slop's rules, the Jev
rules, and the landmines, ai-guard, cevr `effect`, and `enfect` rules through their wrappers (see
[Which rules take a mode](./modes.md#which-rules-take-a-mode)). Built-in Oxlint rules and
`effecttsgo/*` cannot take a mode; roll those in with the area overrides below alone.

## Turn the rule on for whole files, area by area

When an area has no findings left, list it in an override at a plain severity. An override's entry
replaces the top-level entry, including its options, so files in the area are checked in full while
everything else stays in changed-lines mode:

```ts
rules: {
  "anti-slop/no-instanceof": ["error", { mode: "changed" }],
},
overrides: [
  {
    // Clean areas: the whole file. Add an area here once its count reaches 0.
    files: ["src/billing/**", "src/users/**"],
    rules: { "anti-slop/no-instanceof": "error" },
  },
],
```

When the last area is clean, change the top-level entry to `"error"` and delete the override.

Roll in by adding areas, never by excluding them. `integrity` (see [modes.md](./modes.md)) passes a
branch that adds an override, widens its globs, or raises `"warn"` to `"error"`, and fails one that
turns the rule `"off"` for an area or lowers its severity. A config that enables the rule everywhere
and turns it off for unfinished areas trips that check on every change to the list.

### Warn first, then error

To make findings visible in editors before they fail anything, list an area at `"warn"`. Like any
override entry, it replaces the top-level `["error", { mode: "changed" }]` in that area, so new
code there only warns until you flip the area to `"error"`. Flip it when its count is 0:

```sh
ANTI_SLOP_MODE=all oxlint -c oxlint.ratchet.config.ts --format json \
  | node tools/oxlint/anti-slop/ratchet/count.ts --rule anti-slop/no-instanceof --area src/billing --json
# {"total":0,"rules":{}}
```

Raising `"warn"` to `"error"` passes `integrity`; going back down does not.

## The gardening loop

The remaining findings are cleaned in small pull requests that contain fixes only. The rule's
enablement for an area is committed only when that area is clean, so no pull request ever turns on
a rule that fails.

One iteration:

1. Start a branch from the default branch.
2. Write the temporary config, if it is not there, and count.
3. Pick the work: N findings (for example 10) in one area. Finishing the area with the fewest
   findings first lets you enable the rule there soonest; the area with the most findings is where
   the rule matters most.
4. List them with `--area <area> --list <N>` and fix only those. Fix each at its cause, as the rule's
   message says. Do not add disable comments, casts, or `"off"` overrides.
5. Run the normal lint, typecheck, and tests.
6. Count again. If the area reached 0, add it to the override in the committed config.
7. Check that `git status` shows only the fixes (and, at step 6, the config change), not the
   temporary config. Open the pull request.

Keep one loop pull request open at a time, so fixes never pile up faster than they are reviewed. The
`ratchet-anti-slop-rule` skill in this repository walks an agent through this loop.

### As a control loop

The gardening loop is an agentic control loop, and the `design-control-loop` skill in this
repository can schedule it:

| Part | Here |
| --- | --- |
| Set point | 0 findings of the rule; per area, then everywhere. |
| Sensor | The temporary config and `ratchet/count.ts --json`. |
| Controller | Picks the area and the N findings for the next pull request. |
| Actuator | A coding agent following the `ratchet-anti-slop-rule` skill. |
| Dampener | `mode: "changed"` plus the clean-area override: new findings fail the pull request that adds them. |

Run `design-control-loop` to wire it into CI on a schedule, with its one-open-PR limit and a
memory file for reviewer feedback.
