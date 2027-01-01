---
name: install-anti-slop
description: Install, configure, update, or upgrade vendored anti-slop Oxlint plugins. Use when adding anti-slop, picking up upstream rules or fixes, or migrating an existing installation while preserving local customizations.
---

# Install or update anti-slop

Anti-slop is vendored code: the target repository owns its rules, diagnostics, tests, and configuration. Preserve those choices when bringing in upstream changes.

## Choose the path

Read the repository's agent instructions and `git status`. Identify its package manager, Oxlint/Vite+ configuration, and any existing anti-slop entry points, including renamed or relocated copies referenced by `jsPlugins`.

- **Existing installation — update, upgrade, migrate, or reconfigure:** read [Update a vendored installation](references/update.md) and follow that procedure instead of the fresh-install steps below.
- **No installation — fresh install:** follow the procedure below. If the user requested an update but no installation can be found, confirm the target before installing.

Complete when the operation and target path are established and pre-existing work is identified.

## Fresh install

1. Copy the bundled plugin from this skill. Run from the target repository:

   ```bash
   node <skill-directory>/scripts/install.mjs
   ```

   This creates `tools/oxlint/anti-slop/`. Pass another relative destination as the first argument when the repository has an established tooling layout. Add `--jev` only when the user opts into the Jev rules in step 4: it also copies the built `oxlint-plugin-jev` fork from `assets/oxlint-plugin-jev/` to `oxlint-plugin-jev/` beside the plugin (`--jev=<path>` for another place). The script refuses to replace an existing destination; route existing copies through the update procedure rather than `--force`.

   Preserve the nested `vendor/eslint-stylistic/LICENSE` and `UPSTREAM.md`; they travel with the copied rule. Readability enforcement is self-contained and requires no Stylistic plugin dependency.

   Complete when the files, including vendored license and provenance, exist at the agreed destination without replacing an existing copy.

2. Install the tested dependency versions below. They are the versions this skill's source is tested with, and `@effect/tsgo` 0.74.4 supports exactly this `oxlint`/`tsrs` pairing. Pin each one exactly (no `^` or `~`). Do not look up other versions in the npm registry or in package READMEs; if the user wants newer versions, tell them to update anti-slop's own `package.json` and refresh this skill instead.

   | Package | Version | Install when |
   | --- | --- | --- |
   | `oxlint` | `1.96.0` | Always |
   | `@oxlint/plugins` | `1.96.0` | Always; the copied source imports it |
   | `@interfere/landmines` | `0.1.0` | Always |
   | `eslint-plugin-ai-guard` | `1.4.8` | Always |
   | `@typescript-eslint/parser` | `8.73.0` | Always; `ai-guard integrity` needs it to read TypeScript |
   | `@effect/tsgo` | `0.74.4` | Effect repositories |
   | `tsrs` | `7.1.0-beta.tsrs8` | Always; the type-aware rules in step 3 run on it |
   | `oxlint-plugin-effect` | `0.32.4` | Effect 4.1 or later |
   | `@enfect/oxlint` | `0.10.1` | Effect repositories |
   | `oxlint-tsgolint` | `7.0.2009` | Only for the tsgolint fallback in step 3 |
   | `ai` | `7.0.173` | Only for the opt-in model checks in step 4 |
   | `zod` | `4.6.7` | Only for the opt-in model checks in step 4 |
   | `@ai-sdk/typesafe-ai` | `3.0.40` | Only for the diff rules' TypeSafe backend in step 4 |
   | `@ai-sdk/openai-compatible` | `3.0.92` | Only for the diff rules' `LLM_JUDGE_BASE_URL` backend in step 4 |

   - All of them are development dependencies.
   - If the repository already depends on `oxlint` at another version, or uses Vite+ (which bundles its own Oxlint), report the installed version. On an Effect repository, `@effect/tsgo` 0.74.4 supports only Oxlint 1.93.0 through 1.96.0; ask before moving `oxlint` and `@oxlint/plugins` together to `1.96.0`. Otherwise install `@oxlint/plugins` at exactly the repository's `oxlint` version, and ask before upgrading when it is older than 1.94 (`oxlint-plugin-effect` and the anti-slop plugins need 1.94 or later).
   - `@interfere/landmines` loads its testing rules from the package, not from the vendored copy, and needs Node 22.18 or later. `eslint-plugin-ai-guard` loads its `ai-guard` rules through the `plugins/ai-guard.ts` wrapper, and the `integrity` script runs its `ai-guard integrity` command. Its `eslint` peer dependency is installed automatically by npm 7+ and pnpm; with a package manager that does not install peers, install `eslint` too.
   - Do not replace the package manager or rewrite unrelated dependency ranges.

   Complete when the tested versions (or the repository's existing, user-approved `oxlint` pair) are installed and unrelated dependency ranges are preserved.

3. Register the generic plugin, configure ignores, and enable all generic rules in the repository's existing Oxlint configuration (`oxlint.config.ts` with `defineConfig`, `.oxlintrc.json`, or `lint` in a Vite+ config); anti-slop needs no config wrapper. Merge these fields with the existing configuration:

   ```ts
   ignorePatterns: [
     ".agent/**",
     ".agents/**",
     ".claude/**",
     ".codex/**",
     ".continue/**",
     ".cursor/**",
     ".gemini/**",
     ".opencode/**",
     ".pi/**",
     ".roo/**",
     ".windsurf/**",
     "tools/oxlint/anti-slop/**",
   ],
   jsPlugins: [
     { name: "anti-slop", specifier: "./tools/oxlint/anti-slop/index.ts" },
     { name: "landmines", specifier: "./tools/oxlint/anti-slop/plugins/landmines.ts" },
     { name: "ai-guard", specifier: "./tools/oxlint/anti-slop/plugins/ai-guard.ts" },
   ],
   ```

   `plugins/landmines.ts`, `plugins/ai-guard.ts`, `plugins/effect.ts`, and `plugins/enfect.ts` are small wrappers that import `@interfere/landmines/testing`, `eslint-plugin-ai-guard`, `oxlint-plugin-effect/plugin`, and `@enfect/oxlint` and add a `mode` option to each of their rules (see "Rule modes" below). Register the wrapper, not the package, under the usual plugin name. Each imports only its own package, so delete the wrappers for packages the repository does not install, or a typecheck that includes the vendored folder fails.

   Keep every existing ignore. Adjust the final pattern when the plugin was copied elsewhere. Inspect the repository for other project-local agent tooling directories and add them rather than linting installed skills, hooks, or generated agent configuration as application source. Do not broadly ignore all dot-directories, because some repositories keep owned source or checks in them.

   For Vite+, add these fields to `lint.ignorePatterns` and `lint.jsPlugins`. Also merge the same patterns into `fmt.ignorePatterns` so `vp check` does not reformat installed agent assets or the vendored plugin. Merge existing entries instead of replacing them.

   Enable these rules at `"error"`, including the native Oxlint companion rules:

   ```json
   {
     "anti-slop/max-ternary-depth": ["error", { "maxDepth": 2 }],
     "oxc/no-accumulating-spread": "error",
     "complexity": ["warn", { "max": 15 }],
     "typescript/no-non-null-assertion": "error",
     "anti-slop/no-array-filter-map": "error",
     "anti-slop/no-reduce-accumulator-copy": "error",
     "anti-slop/no-chained-type-assertions": "error",
     "anti-slop/no-conditional-spread": "error",
     "anti-slop/no-dev-env-branch": "error",
     "anti-slop/no-disabled-type-assertion-rules": "error",
     "anti-slop/no-instanceof": "error",
     "anti-slop/no-known-value-widening": "error",
     "anti-slop/no-module-mocking": "error",
     "anti-slop/no-object-parameters": "error",
     "anti-slop/no-reflect-apply": "error",
     "anti-slop/no-reflect-get": "error",
     "anti-slop/no-reprovide-ambient-service": "error",
     "anti-slop/no-runtime-typeof": "error",
     "anti-slop/no-shape-in-symbol-names": "error",
     "anti-slop/no-unknown-parameters": "error",
     "anti-slop/no-unknown-returns": "error",
     "anti-slop/no-unknown-type-aliases": "error",
     "anti-slop/no-unsafe-dictionary-type": "error",
     "anti-slop/no-widen-then-assert": "error",
     "anti-slop/require-readable-spacing": "error",
     "anti-slop/require-safety-comment-for-type-assertion": "error",
     "landmines/strict-msw": "error",
     "landmines/no-fixed-sleep": "error",
     "landmines/no-unsignaled-poll": "error",
     "landmines/no-flake-masking": "error",
     "ai-guard/no-placeholder-implementation": "error",
     "ai-guard/no-test-env-branch": "error",
     "ai-guard/no-tautological-assertion": "error",
     "ai-guard/no-assertionless-test": "error",
     "ai-guard/no-undeclared-import": "error",
     "ai-guard/no-silent-fallback": "error"
   }
   ```

   The four `landmines/*` rules come from the `@interfere/landmines/testing` plugin and catch tests that pass without proving anything: MSW started without `onUnhandledRequest: "error"` (`strict-msw`), fixed real-time sleeps in tests and hooks (`no-fixed-sleep`), `vi.waitFor` or `expect.poll` on spy or recorder state (`no-unsignaled-poll`), and test retries or raised timeouts (`no-flake-masking`). Enable exactly these four. Do not use the package's `configs/recommended.json`: it has no `plugins` list, so extending it also turns on Oxlint's default plugins, and it enables `no-test-doubles`, `no-comments`, `colocated-tests`, `test-file-names`, `package-exports`, and `no-explicit-return-types`, which conflict with anti-slop's own rules and with comment and return-type policies that anti-slop leaves to the repository. When cleanup is authorized, fix each finding at its cause: await the operation or a deferred its handler resolves instead of sleeping, use fake timers to move time, make MSW fail on unhandled requests, and remove retries and timeout bumps by fixing what the test waits on. Do not add disable comments or the rules' `allow` lists.

   The six `ai-guard/*` rules come from `eslint-plugin-ai-guard`, an ESLint plugin that runs unchanged in Oxlint, and catch shortcuts coding agents take to make work look finished: elision comments such as `// ... existing code ...`, `TODO` stubs, `throw new Error("Not implemented")` bodies, and mock-named data served from production code (`no-placeholder-implementation`), production code that returns a hard-coded result under a test runner (`no-test-env-branch`), assertions that always pass (`no-tautological-assertion`), tests without any assertion (`no-assertionless-test`), imports of packages no `package.json` up to the repository root declares (`no-undeclared-import`), and hard-coded fallbacks for secret environment variables and `catch` blocks that turn a failed call into empty data (`no-silent-fallback`). Enable exactly these six; do not extend the package's presets, whose other rules duplicate anti-slop, Oxlint, or `@effect/tsgo` checks, and do not enable `ai-guard/no-invisible-unicode`. `no-tautological-assertion` treats every function named `assert` as Node's `assert`, including a locally declared invariant helper; a repository should not define its own `assert`, so when cleanup is authorized, rename the helper instead of suppressing the finding.

   `no-dev-env-branch` is the development-mode counterpart of `no-test-env-branch`, ported from it (MIT). It reports production code that, when it detects development (`process.env.NODE_ENV === "development"` or `!== "production"`, the same for `APP_ENV`, `ENV`, `MODE`, and similar variables, `import.meta.env.DEV`, `!import.meta.env.PROD`, `__DEV__`, or a local constant or zero-argument function holding one of those), returns or assigns fake data (a mock-, fake-, stub-, dummy-, fixture-, or placeholder-named value or call, or an object or array built only from literals), returns a success result (`{ success: true }`, `Response.json({ ok: true })`), or skips a check (`return true` from a function named like a verdict, such as `verifyToken` or `isAuthorized`, or a bare `return` from one that throws on failure, such as `requireAuth` or `assertAdmin`). Development-only tooling, logging, local URLs, and other configuration are allowed, as are branches that choose between two constants. Test, fixture, mock, story, script, and config files are skipped. When cleanup is authorized, remove the branch and make the real path work locally.

   `no-instanceof` rejects every `instanceof` expression, in source and tests alike, because `instanceof` fails for values from another realm or a duplicated package and does not say which check the code means. `effecttsgo/instance-of-schema` covers only `instanceof` against Effect Schema types. When cleanup is authorized, use `Schema.is(X)` for schemas and `Schema.Class` values, `Predicate.isTagged`, a `_tag` refinement, or `Schema.is` for tagged errors, `Predicate.isError` for unknown thrown values, and `Array.isArray`, `Predicate.isDate`, `Predicate.isMap`, and similar predicates for builtins; in a repository without Effect, check the property the code reads instead (for example, a string `message`). Do not add disable comments.

   For `no-array-filter-map`, prefer lazy `.values().filter(...).map(...).toArray()` pipelines only when the target runtime supports iterator helpers; otherwise use an appropriate single `flatMap` or locally mutating reducer. Review callback order, indexes, sparse arrays, `thisArg`, and filtering semantics rather than mechanically rewriting chains. Unknown receiver types are deliberately not inferred by this AST/scope rule.

   Pair `no-reduce-accumulator-copy` with native `oxc/no-accumulating-spread`: the custom rule catches supported non-spread copies such as `Object.assign({}, acc, item)`, `Array.from(acc)`, and array accumulator `concat`/`slice` calls. Mutating a fresh local accumulator is allowed; copying individual input items is also allowed. Named callbacks, indirect helpers, and nested accumulator properties are not fully analyzed, so do not claim all quadratic reducers are ruled out.

   Enable Oxlint's built-in `complexity` rule (`eslint/complexity`, cyclomatic complexity) at `"warn"` with `max` 15, turned off for test files with an `overrides` entry (`complexity: "off"`) whose `files` are `["**/*.test.*", "**/*.spec.*", "**/test/**", "**/tests/**", "**/__tests__/**"]`, adapted to the repository's test layout; with the Effect plugin, put it in the shared test override below. It is a built-in rule, so it cannot take `mode: "changed"`; report its warning count instead of fixing them.

   Pair the type-assertion rules with native `typescript/no-non-null-assertion`: `value!` asserts that a value is present with no check and no stated invariant, and `require-safety-comment-for-type-assertion` and `no-chained-type-assertions` only see `as` and `<T>` assertions. When cleanup is authorized, replace each one with a check that narrows (an early return, a thrown invariant error, or an `Option`/`undefined` branch), never with an `as` cast or a disable comment. The rule is in Oxlint's `typescript` plugin, which is on by default; a config that sets `plugins` must list `"typescript"`.

   Also enable these native Oxlint rules, adopted from [cloudflare/oxlint-config](https://github.com/cloudflare/oxlint-config) with its options:

   ```json
   {
     "eqeqeq": "error",
     "curly": "error",
     "prefer-const": "error",
     "no-var": "error",
     "no-self-compare": "error",
     "no-useless-assignment": "error",
     "preserve-caught-error": "error",
     "no-promise-executor-return": "error",
     "no-fallthrough": "error",
     "array-callback-return": "error",
     "no-empty": "error",
     "no-warning-comments": ["error", { "terms": ["@nocommit"] }],
     "no-console": "error",
     "typescript/no-explicit-any": "error",
     "typescript/no-unsafe-assignment": "error",
     "typescript/no-unsafe-call": "error",
     "typescript/no-unsafe-member-access": "error",
     "typescript/no-unsafe-argument": "error",
     "typescript/no-unsafe-return": "error",
     "typescript/no-unsafe-type-assertion": "error",
     "typescript/switch-exhaustiveness-check": ["error", { "allowDefaultCaseForExhaustiveSwitch": true, "considerDefaultExhaustiveForUnions": true }],
     "typescript/no-misused-promises": "error",
     "typescript/return-await": ["error", "error-handling-correctness-only"]
   }
   ```

   As Cloudflare does, turn off `typescript/no-explicit-any`, `typescript/no-unsafe-argument`, `typescript/no-unsafe-assignment`, and `typescript/no-unsafe-member-access` in the test override (the same `files` as `complexity`), and add an `overrides` entry for `["**/*.{js,jsx,mjs,cjs}"]` that turns off `typescript/no-unsafe-argument`, `typescript/no-unsafe-assignment`, `typescript/no-unsafe-call`, `typescript/no-unsafe-member-access`, and `typescript/no-unsafe-return`, because untyped files have nothing to check them against.

   The `typescript/no-unsafe-*`, `switch-exhaustiveness-check`, `no-misused-promises`, and `return-await` rules are type-aware. In an Effect repository they run in the `effect-tsgo --tsrs-lint` pass described below. In any other repository, add `--type-aware` to every `oxlint` or `vp lint` command (scripts, CI steps, and hooks) so Oxlint runs them on `tsrs`; without the flag Oxlint skips them silently. If the type-aware pass fails to start, install `oxlint-tsgolint` at the version in step 2 instead of `tsrs` and report the failure. `no-console` overlaps `effecttsgo/global-console` in Effect repositories. A standalone CLI or script prints by design: where its file already disables `effecttsgo/global-console` with a reason, add `no-console` to that comment; otherwise add an `overrides` entry that lists those entry files and turns `no-console` off, and report the list. `curly` findings are autofixable with `oxlint --fix`.

   If the repository declares `effect` in a package manifest, or the user explicitly requests Effect rules, also register the opt-in Effect plugin:

   ```ts
   jsPlugins: [
     {
       name: "anti-slop-effect",
       specifier: "./tools/oxlint/anti-slop/effect/index.ts",
     },
   ],
   rules: {
     "anti-slop-effect/no-manual-effect-error-tag": "error",
     "anti-slop-effect/no-manual-tag-comparison": "error",
     "anti-slop-effect/no-manual-tagged-construction": "error",
     "anti-slop-effect/no-manual-tagged-type": "error",
     "anti-slop-effect/no-ordie-in-service-construction": "error",
     "anti-slop-effect/no-service-constructor-imports": "error",
     "anti-slop-effect/no-service-parameters": "error",
     "anti-slop-effect/no-static-effect-service-forwarders": "error",
     "anti-slop-effect/no-test-code-in-src": "error",
     "anti-slop-effect/no-unbounded-retry": "error",
     "anti-slop-effect/prefer-effect-match": "error",
     "anti-slop-effect/prefer-tagged-error-handling": "error",
     "anti-slop-effect/prefer-yield-service": "error",
     "anti-slop-effect/require-cause-when-narrowing": "error",
     "anti-slop-effect/require-operation-span": "error",
     "anti-slop-effect/require-service-make-layer": "error",
     "anti-slop-effect/stream-large-files": "error",
     "anti-slop-effect/throw-in-effect-gen": "error",
   },
   overrides: [
     {
       // The shared test override. The cevr and enfect sections below add their test-only rules to it.
       files: ["**/*.test.*", "**/*.spec.*", "**/test/**", "**/tests/**", "**/__tests__/**"],
       rules: { complexity: "off", "anti-slop-effect/throw-in-effect-gen": "off" },
     },
   ],
   ```

   `no-static-effect-service-forwarders` rejects static members of a service class that only fetch the service and call one of its methods (`static find = (id) => Users.use((users) => users.find(id))`); callers should `yield* Users` and call the method, so the dependency is visible where it is used. `no-unbounded-retry` is ported from cevr/effect-oxlint's `noUnboundedRetry` (MIT) and requires every `Effect.retry`, `Effect.retryOrElse`, `Stream.retry`, and `HttpClient.retryTransient` policy to stop: a `times` option, `Schedule.upTo({ times })` or `Schedule.upTo({ duration })`, `Schedule.max` with `Schedule.recurs` or `Schedule.during`, a bounded constructor, or a later `Effect.timeout` in the same pipeline. Schedules it cannot read (imports, function results, custom combinators) are left alone. `throw-in-effect-gen` is ported from mpsuesser/enfect's `throw-in-effect-gen` (MIT) and rejects a `throw` whose nearest enclosing function is the generator passed to `Effect.gen`, `Effect.fn` (including `Effect.fn("name")(function* ...)`), or `Effect.fnUntraced`, where it becomes a defect instead of a typed failure. A synchronous function invoked in place counts as part of the generator, and a `throw` inside a `try` block with a `catch` clause is allowed. Throws in helpers, promise callbacks, object methods, and callbacks passed to `Effect.try`, `Effect.tryPromise`, or `Effect.sync` belong to those functions and are not reported. Turn it off for test files with the `overrides` block above, adapted to the repository's test layout, because tests throw inside generators on purpose. When cleanup is authorized, replace each finding with `return yield* Effect.fail(...)` or `return yield* new MyTaggedError({...})`. `stream-large-files` is ported from mpsuesser/enfect's `stream-large-files` pattern (MIT) and rejects `fs.readFile` and `fs.readFileString` on a path named like large data (whole words such as `log`, `export`, `dump`, `csv`, or `jsonl`), taken from a listing (`files[i]`, `entry.path`), or built with `path.join`, `path.resolve`, or `+` from a computed file name, because they load the whole file into memory; `path.join(dir, "package.json")` names a known file and is allowed. When cleanup is authorized, stream the file with `fs.stream(path)`, `Stream.decodeText()`, and `Stream.splitLines`.

   Keep `require-service-make-layer` at `"error"`: every production `Context.Service` class needs `make` and a static `layer` built from it. Move standalone service construction into `make`, but keep helpers that compose existing layers. Use `allowTagOnly: true` only when the user requests an exception for host-provided tags.

   Merge these entries with the generic plugin configuration rather than replacing it. Do not enable the Effect plugin merely because Effect appears transitively in a lockfile; require a direct package-manifest dependency or an explicit user request. The rule covers relative project imports. Report package-alias imports as a current limitation rather than pretending they are enforced.

   For Effect repositories, also install `@effect/tsgo` for type-aware Effect language service rules. They run on the Effect-patched build of tsrs, Oxlint's Rust type-aware backend. Install `@effect/tsgo` and `tsrs` at the versions in step 2, which support Oxlint 1.93.0 through 1.96.0, and do not install `oxlint-tsgolint`. Run the lint through the wrapper, which loads the patched Oxlint binding and the patched tsrs without modifying `node_modules`: `"lint": "effect-tsgo --tsrs-lint oxlint --type-check"` (keep the existing paths and flags), or `effect-tsgo --tsrs-lint vp check` and `effect-tsgo --tsrs-lint vp lint` for Vite+. `--type-check` reports TypeScript errors for the whole `tsconfig.json` program in the same tsrs pass, so replace a separate `tsc --noEmit` typecheck with it; if the lint cannot take `--type-check`, typecheck with `effect-tsgo tsrs --noEmit` instead of `tsc`. Plain `oxlint` rejects the `effecttsgo` plugin, so every script, CI step, and hook that lints must use the wrapper. Do not add `effect-tsgo patch --oxlint`: it requires `oxlint-tsgolint`. Add `{ "name": "@effect/language-service", "diagnostics": false }` to `compilerOptions.plugins` in `tsconfig.json`. Extend every preset and promote its rules to errors. After the spread, turn off the three API stability checks and `missing-pipeable-signature`, which demands Effect-style data-last overloads on every exported multi-argument function:

   ```ts
   import { presets } from "@effect/tsgo/oxlint-presets";
   import { Array, Record, Struct } from "effect";

   const effectTsgoPresets = Record.values(presets);

   const effectTsgoRules = Array.flatMap(effectTsgoPresets, (preset) =>
     preset.rules === undefined ? [] : Struct.keys(preset.rules),
   );

   export default defineConfig({
     extends: effectTsgoPresets,
     rules: {
       ...Record.fromEntries(
         Array.map(effectTsgoRules, (rule): [string, "error"] => [rule, "error"]),
       ),
       "effecttsgo/missing-pipeable-signature": "off",
       "effecttsgo/unstable-api-usage": "off",
       "effecttsgo/experimental-api-usage": "off",
       "effecttsgo/api-stability-leak": "off",
     },
   });
   ```

   The config uses Effect's `Array`, `Record`, and `Struct` because the lint checks `oxlint.config.ts` too: written with `Object.values`, `Object.keys`, and `Object.fromEntries`, it fails the `effecttsgo` rules it enables.

   `--tsrs-lint` is experimental in `@effect/tsgo`. If `effect-tsgo --tsrs-lint` fails to start or crashes on the repository, fall back to tsgolint: install `oxlint-tsgolint` at the version in step 2, add `"prepare": "effect-tsgo patch --oxlint"` and run it, and lint with plain `oxlint`. Report the fallback and the tsrs failure to the user.

   When the repository's direct `effect` dependency is 4.1 or later, also install [`oxlint-plugin-effect`](https://github.com/cevr/effect-oxlint) (cevr/effect-oxlint, MIT) as a development dependency at the version in step 2. Its rules load from the package, not from the vendored copy. The plugin imports `effect` at runtime (peer range `>=4.1.0 <5`) and depends on `@oxlint/plugins` ^1.94. On Effect 3 or 4.0, skip it and report why; do not upgrade `effect` for it. If the repository's `oxlint` is older than 1.94, report that and ask before upgrading `oxlint` and `@oxlint/plugins` together. Register its wrapper, `plugins/effect.ts`, and enable exactly these twelve rules:

   ```ts
   jsPlugins: [
     { name: "effect", specifier: "./tools/oxlint/anti-slop/plugins/effect.ts" },
   ],
   rules: {
     "effect/noAliasTestLayer": "error",
     "effect/noEagerAcquire": "error",
     "effect/noManagedRuntimeInEffect": "error",
     "effect/noPerCallCacheConstruction": "error",
     "effect/noPointFreeLog": "error",
     "effect/noRunCollectOnUnboundedStream": "error",
     "effect/noSilentCatchAll": "error",
     "effect/noUnboundedConcurrency": "error",
     "effect/requireSuppressionReason": "error",
     "effect/requireForceKillAfter": "error",
     "effect/noLocaleCompare": "error",
     "effect/noDynamicImports": "error",
   },
   overrides: [
     {
       // CommonJS files and JS tool configs can only load modules with require().
       files: ["**/*.cjs", "**/*.mjs", "**/*.config.js"],
       rules: { "effect/noDynamicImports": "off" },
     },
   ],
   ```

   These rules catch Effect code that type-checks but misbehaves at runtime: a `Test`/`Fake`/`Stub`/`Mock` layer that only returns the live layer (`noAliasTestLayer`), an `acquireRelease` whose resource is built before acquire runs (`noEagerAcquire`), `ManagedRuntime.make` inside an Effect program (`noManagedRuntimeInEffect`), `Effect.cached` or `Cache.make` inside an `Effect.fn` operation, which builds new cache state on every call (`noPerCallCacheConstruction`), a logger passed point-free to a callback that also receives an index (`noPointFreeLog`), `Stream.runCollect` on a stream that never ends (`noRunCollectOnUnboundedStream`), `catch`/`catchCause` handlers that turn every failure into `Effect.void` (`noSilentCatchAll`), `concurrency: "unbounded"` over a collection that can grow (`noUnboundedConcurrency`), lint, Effect, or TypeScript suppressions without a ` -- ` reason (`requireSuppressionReason`), and `ChildProcess.make` commands without `forceKillAfter`, whose child can ignore SIGTERM and hold its scope open forever when interrupted (`requireForceKillAfter`), and `localeCompare` or `Intl.Collator`, which order strings by the process locale so the same data sorts differently on different machines; use `Order.String` (`noLocaleCompare`), and an inline `import()` instead of a static import or a named loader such as `const loadX = () => import("x")`, plus every `require()` and `createRequire()` outside `*.cjs`, `*.mjs`, and `*.config.js` files (`noDynamicImports`). `noDynamicImports` also reports `const X = lazy(() => import("./X"))`; when cleanup is authorized, bind the loader first (`const loadX = () => import("./X")`) and pass it to `lazy`. React Native asset requires such as `require("./icon.png")` are reported too; report their count and ask before adding an override for them. `noUnboundedConcurrency` pairs with `effecttsgo/missing-concurrency-option`: the tsgo rule asks for a concurrency option and this rule rejects `"unbounded"` as the answer. Turn `noUnboundedConcurrency` off for tests in the shared test override (the enfect section below shows the merged override).

   Do not extend `presets/recommended.json` or spread the `recommended` preset, and do not enable other `effect/*` rules. The preset turns on rules that duplicate anti-slop, landmines, or `@effect/tsgo` checks (the anti-slop copies such as `noChainedTypeAssertions`, plus `noModuleMocks`, `noFixedWaitInTests`, `noNestedEffectGen`, `preferEffectFn`, `noEffectDo`, `noGlobals`, and `noNodeBuiltinImport`), bans ordinary language features (`noNullish`, `noTernary`, `noAsyncFunction`, `noThrowStatement`, `noTryCatch`, `noNewPromise`, `noNewError`, `noAs`, and `noComments`, which also deletes the SAFETY comments `require-safety-comment-for-type-assertion` requires), and encodes runtime or test-layout policy that anti-slop leaves to the repository. `effect/noUnboundedRetry` stays off because version 0.32.4 reports retries bounded with `Schedule.upTo({ times })` or `Schedule.upTo({ duration })`, the Effect 4.1 way to bound a schedule, and retries followed by `Effect.timeout`; `anti-slop-effect/no-unbounded-retry` is the corrected port.

   When cleanup is authorized, fix each finding at its cause: give each suppression a reason after ` -- ` that says why the check does not apply (or remove the suppression), choose a finite concurrency, record the cause before recovering or recover a named failure instead of erasing it (switching to `Effect.ignore` hides the same failure), build the resource inside acquire, construct caches once in the owning layer, terminate a stream with `take`, `takeUntil`, `takeWhile`, or `timeout` before collecting it, and name `forceKillAfter` (for example `"5 seconds"`) on each `ChildProcess.make`, or `killSignal: "SIGKILL"`.

   In every Effect repository, also install [`@enfect/oxlint`](https://github.com/mpsuesser/enfect/tree/main/plugins/oxlint) (mpsuesser/enfect, MIT) as a development dependency at the version in step 2. It depends on its own `effect` and `@oxlint/plugins` ^1.85, so it does not constrain the repository's Effect version. Register its wrapper, `plugins/enfect.ts`, under the name `enfect`, never `effect`, which is cevr's plugin, and enable exactly these eleven rules at the severities shown, with the overrides below:

   ```ts
   jsPlugins: [
     { name: "enfect", specifier: "./tools/oxlint/anti-slop/plugins/enfect.ts" },
   ],
   rules: {
     "enfect/effect-promise-vs-trypromise": "error",
     "enfect/prefer-redacted-config": "error",
     "enfect/avoid-option-getorthrow": "error",
     "enfect/effect-run-in-body": "error",
     "enfect/no-cause-in-http-response": "error",
     "enfect/no-effect-ignore-then-as": "error",
     "enfect/avoid-expect-in-if": "error",
     "enfect/yield-in-for-loop": "warn",
     "enfect/prefer-duration-constructors": "error",
     "enfect/avoid-mutable-state": "error",
     "enfect/prefer-option-over-null": "error",
   },
   overrides: [
     {
       // The shared test override, merged with the anti-slop-effect and cevr entries. Keep only the
       // entries for plugins the repository registers.
       files: ["**/*.test.*", "**/*.spec.*", "**/test/**", "**/tests/**", "**/__tests__/**"],
       rules: {
         complexity: "off",
         "anti-slop-effect/throw-in-effect-gen": "off",
         "effect/noUnboundedConcurrency": "off", // Effect 4.1 or later only
         "enfect/effect-promise-vs-trypromise": "off",
         "enfect/avoid-option-getorthrow": "off",
         "enfect/effect-run-in-body": "off",
       },
     },
     {
       // Entry points. Replace these examples with the repository's real entry files.
       files: ["src/main.ts", "bin/**", "**/worker.ts"],
       rules: { "enfect/effect-run-in-body": "off" },
     },
   ],
   ```

   They reject every `Effect.promise`, whose rejection becomes a defect instead of a typed failure (`effect-promise-vs-trypromise`), secret-named configuration read with `Config.String` or `Config.NonEmptyString`, or a secret-named `Schema.String` field in `Config.schema`, instead of a redacted value (`prefer-redacted-config`), any `.getOrThrow` member access (`avoid-option-getorthrow`), every `Effect.runSync`, `Effect.runPromise`, and `Effect.runFork` outside an entry point (`effect-run-in-body`), `Cause.pretty`, `Cause.squash`, or a caught cause or error rendered into an HTTP response body (`no-cause-in-http-response`), `Effect.ignore` immediately before `Effect.as` in a pipe, which only hides the failure (`no-effect-ignore-then-as`), `expect` inside an `if`, which passes when the branch is skipped (`avoid-expect-in-if`), `yield*` inside a `for` loop instead of `Effect.forEach` with an explicit concurrency (`yield-in-for-loop`), a raw number of milliseconds passed to `Effect.sleep`, `Effect.delay`, `Effect.timeout*`, `Schedule.spaced`, `Schedule.fixed`, `Schedule.windowed`, `Schedule.duration`, or a `duration` option instead of a `Duration` constructor (`prefer-duration-constructors`), and `let` inside `Layer.effect`, `Layer.succeed`, or a `Context.Service` `make`, where it hides fiber-visible state; use `Ref`, `SynchronizedRef`, or `Effect.cached` (`avoid-mutable-state`), and every `T | null`, `T | undefined`, or `T | null | undefined` union written in a type position: annotations, parameters, return types, aliases, interface members, casts, and type arguments such as `Promise<User | null>`. Optional properties and parameters (`name?: string`), inferred types, and `T | void` are not reported, and there is no exemption for JSON, DOM, or third-party boundary types; use `Option<T>` (`prefer-option-over-null`). Do not use the package's other rules: most duplicate anti-slop, `@effect/tsgo`, or cevr checks, or ban ordinary language features. `enfect/throw-in-effect-gen` stays off because version 0.10.0 reports every `throw` lexically inside the generator, including throws in nested helpers, promise callbacks, object methods, and `Effect.sync` thunks, and misses `Effect.fn("name")(function* ...)`; `anti-slop-effect/throw-in-effect-gen` is the corrected port. `effect-promise-vs-trypromise`, `yield-in-for-loop`, `effect-run-in-body`, `avoid-expect-in-if`, `avoid-mutable-state`, and `prefer-option-over-null` produce many findings in established codebases; report the counts and fix them only when cleanup is authorized.

   Effects run only at entry points, so `effect-run-in-body` stays an error everywhere except the entry-point override and tests. Find the repository's real entry points and list each file in that override: the files that package manifests name in `main` and `bin`, CLI entry files, server, worker, and job start files, and the files that `start`, `dev`, and deployment scripts run, such as `src/main.ts`, `bin/**`, or `**/worker.ts`. Do not use a broad default such as `**/index.ts` or `src/**`, and do not list a file only because it currently calls `Effect.runPromise`. A promise-returning wrapper outside the entry points (`export const getUser = (id) => Effect.runPromise(...)`) stays reported; when cleanup is authorized, return the Effect and run it at the entry point. `effect-promise-vs-trypromise`, `avoid-option-getorthrow`, and `noUnboundedConcurrency` are off for tests only; `prefer-option-over-null` stays an error in tests too. In source, `effect-promise-vs-trypromise` has no exemptions: it also reports `Effect.promise` in `acquireRelease` release handlers and finalizers and in lazy `() => import(...)` loads, so do not add overrides or allow lists for them.

   Complete when the generic rules, eligible Effect rules, the eleven `enfect/*` rules, and, on Effect 4.1 or later, the twelve `effect/*` rules and the `noDynamicImports` override are registered, the shared test override and the entry-point override listing the repository's real entry files are in place, and existing configuration is preserved.

   If a package manifest declares `xstate` as a direct dependency, or the user asks for XState rules, also register the opt-in XState plugin. Do not enable it for a transitive `xstate` in a lockfile:

   ```ts
   jsPlugins: [
     { name: "anti-slop-xstate", specifier: "./tools/oxlint/anti-slop/xstate/index.ts" },
   ],
   rules: {
     "anti-slop-xstate/no-direct-xstate-create-machine": "error",
     "anti-slop-xstate/no-direct-xstate-use-selector": "error",
     "anti-slop-xstate/no-multiple-xstate-hooks": "error",
     "anti-slop-xstate/no-single-use-xstate-actions": "error",
     "anti-slop-xstate/no-single-use-xstate-guards": "error",
     "anti-slop-xstate/require-xstate-event-satisfies": "error",
   },
   ```

   They require machines built with `setup({ ... }).createMachine(...)` rather than `createMachine`, reject `useSelector` from `@xstate/react` and a second `useMachine`, `useActor`, or `useActorRef` in one component, reject `setup` actions and guards the machine references only once (inline those), and require `send({ type: ... } satisfies MachineEvent)` in files that import XState. The `no-direct-xstate-use-selector` and `no-multiple-xstate-hooks` rules only apply to React code.

   Rule modes: every rule, Jev rules included, checks the whole file. Oxlint's native rule syntax `["error", { mode: "changed" }]` limits a rule to lines changed against the merge base of `HEAD` and the default branch (`docs/modes.md` upstream). anti-slop's own rules and the Jev rules accept `mode` directly, and the `plugins/` wrappers add it to the landmines, ai-guard, `effect`, and `enfect` rules. Built-in Oxlint rules and `effecttsgo/*` cannot take a mode. Do not set any rule to `"changed"` during installation; leave every entry as a plain severity (or severity with the rule's own options) and tell the user the option exists.

   Complete when the generic rules and every eligible opt-in plugin are registered and existing configuration is preserved. The model checks, git hooks, and CI below are separate steps that each need the user's opt-in.

4. Optional model checks: off by default. Each one sends source code to a third-party model service and is billed by that service, so describe what it sends and where before installing it, and install it only when the user opts in. Skip this step otherwise; nothing else in the install contacts a model service, and every other rule runs locally.

   | Check | What it sends | Where it goes | Credential the user sets |
   | --- | --- | --- | --- |
   | Jev rules | Each matched function, call, JSX element, or file | TypeSafe (`https://api.typesafe.ai`), or Vercel AI Gateway (`https://ai-gateway.vercel.sh`) for a gateway model id or judge mode | `TYPESAFE_API_KEY`, or `AI_GATEWAY_API_KEY` |
   | Diff rules | The branch diff, in chunks | TypeSafe, Vercel AI Gateway, an OpenAI-compatible server the user names in `LLM_JUDGE_BASE_URL`, or a local command the user names | `TYPESAFE_API_KEY`, `AI_GATEWAY_API_KEY`, `LLM_JUDGE_BASE_URL` with `LLM_JUDGE_MODEL`, or a judge `command` |

   Without a credential, both warn once and send nothing.

   - **Jev rules** (the Effect questions for Effect repositories, the Martin Fowler smell questions for any repository): these use Kyle Mistele's fork of `oxlint-plugin-jev`, which is not on npm. Run the installer with `--jev` and add the vendored build as a local package so its dependencies (`ai`, `@ai-sdk/typesafe-ai`, `zod`, `synckit`) install normally, for example `npm install --save-dev ./tools/oxlint/oxlint-plugin-jev`, which records `"oxlint-plugin-jev": "file:tools/oxlint/oxlint-plugin-jev"`. It needs Node 22 or later. Add `tools/oxlint/oxlint-plugin-jev/**` to the lint and format ignores.
     - Register the plugin entries in `jsPlugins`: `{ name: "anti-slop-effect-jev", specifier: "./tools/oxlint/anti-slop/jev/plugin.ts" }` (Effect repositories) and `{ name: "anti-slop-martinfowler-jev", specifier: "./tools/oxlint/anti-slop/martinfowler/jev-plugin.ts" }`. Every question is its own rule, `<plugin>/<id>`.
     - Enable them in the same Oxlint config, as `docs/jev.md` upstream shows: every `effectSourceJevRules` id at `"error"` and every `martinFowlerJevRules` id at `"warn"`, plus an `overrides` block for test globs that turns the source and smell rules `"off"` and `anti-slop-effect-jev/test-cannot-fail` `"error"`. Keep the user's per-question severity choices; `"off"` sends nothing. The rules run whenever a credential is set; like every rule they check whole files. Tell the user that the editor extension calls Jev on every edit if a credential is in the editor's environment, so the key belongs in the shell or CI that runs the hooks, not the editor. Do not create a separate `oxlint.jev.config.ts`.
     - Tell the user to set `TYPESAFE_API_KEY` (or `AI_GATEWAY_API_KEY` for an AI Gateway model id), as a CI secret too; both plugin entries set `ci: "fail"`, so a CI run without a key fails. For pull-request jobs, set `ANTI_SLOP_BASE=origin/<base>` and fetch the base. For judge mode (any AI SDK chat model instead of Jev), add `judge: { model }` in the vendored `plugin.ts` and `jev-plugin.ts`; a bare model id goes through AI Gateway (`AI_GATEWAY_API_KEY`), or `judge.provider` names a module default-exporting an AI SDK provider, whose package the user installs.
     - The two plugins send up to two requests per file. If the user wants one, build a single `createJevPlugin` from both presets as `docs/jev.md` ("Two plugins, or one") shows and register it instead.
   - **Diff rules:** add `"lint:diff": "node tools/oxlint/anti-slop/diff-rules/run.ts"` and run it in CI after the lint, not in the editor or pre-commit hook. Without a credential it warns and exits 0. The model backends load the Vercel AI SDK from the consumer's `node_modules`, so install, at the versions in step 2, only what the chosen backend needs: `ai zod @ai-sdk/typesafe-ai` for TypeSafe, `ai zod` for AI Gateway, and `ai zod @ai-sdk/openai-compatible` for a server at `LLM_JUDGE_BASE_URL`; the `command` backend needs nothing. A typecheck that includes the vendored folder needs `ai` installed. Keep the vendored copy outside `node_modules`, where Node does not strip types. Add `anti-slop-diff-rules.config.ts` only for local rule, cutoff, or exclude changes.

   The **Martin Fowler AST smells** are not model checks: they run locally and cost nothing. Offer them to every repository: register `anti-slop-martinfowler` with its rules at `"warn"` (see the README). They can run in the editor.

   Record the vendored `oxlint-plugin-jev` fork commit (from `tools/oxlint/oxlint-plugin-jev/UPSTREAM.md`) in anti-slop's `UPSTREAM.md` when any Jev rules are installed.

   Complete when each opted-in check is installed with the user knowing where it sends code, and no model check is installed without that opt-in.

5. Add the `integrity` script, `"integrity": "node tools/oxlint/anti-slop/integrity/run.ts"`. It compares the working tree with the merge base of `HEAD` and the default branch (`--base <ref>` or `ANTI_SLOP_BASE` overrides), runs `ai-guard integrity --enforce` (focused tests, new suppressions, weakened ESLint, TypeScript, test, coverage, script, CI, and hook settings) without its findings on deleted, skipped, or shrunken tests, looser assertions, and snapshot updates, which are often intentional, and adds anti-slop's checks for `oxlint-disable`/`eslint-disable` comments without a ` -- reason` and for `.oxlintrc.json` or `oxlint.config.ts` changes that lower or remove a rule, turn one off, add `ignorePatterns`, or remove a `jsPlugins` entry. It is deterministic, uses no network, and exits 1 when a check was weakened. On the branch that adds anti-slop itself, it reports the new overrides and ignore patterns, because the merge base has no anti-slop configuration; that is expected until the install reaches the default branch, so report it rather than changing the configuration. When it reports a finding, fix the cause instead of accepting it; `ai-guard integrity --accept` records an acceptance in `.ai-guard-baseline.json` and is for the user to run, not the agent.

6. Git hooks and CI: **ask first, and install nothing in this step without a yes.** Hooks change what every `git commit` and `git push` runs for everyone who clones the repository, so they need the user's explicit consent even when the rest of the install was requested.

   Before asking, tell the user exactly what would change:
   - With an existing hook tool (husky, lefthook, simple-git-hooks, or Vite+'s hook configuration): new pre-commit and pre-push entries in that tool's configuration.
   - Without one: new `.githooks/pre-commit` and `.githooks/pre-push` files, and a `"prepare": "git config core.hooksPath .githooks"` script, which points every clone's Git hooks at `.githooks/` the next time it runs the package manager's install. That replaces any hooks the user keeps in `.git/hooks`.
   - pre-commit runs `node tools/oxlint/anti-slop/modes/lint.ts commit` (free rules on staged files). pre-push runs `node tools/oxlint/anti-slop/modes/lint.ts push` (free rules, plus Jev rules when a credential is set), then the `integrity` script. Effect repositories append their lint command, for example `... push effect-tsgo --tsrs-lint oxlint --type-check`.

   If the user declines, skip hooks, leave `core.hooksPath` and `prepare` untouched, and report how to run the same commands by hand. Never add `--no-verify` or other hook bypasses. Undo is `git config --unset core.hooksPath` plus removing the `prepare` script and `.githooks/`.

   CI runs the pre-push commands, plus the diff rules when the user opted into them. Add the GitHub Actions workflow from `docs/modes.md` upstream only when the repository uses GitHub Actions and the user asks for CI.

   Complete when hooks are installed with the user's explicit yes, or skipped and reported.

7. Run the repository's lint command and typecheck. When tsrs is installed, the typecheck is the lint's `--type-check` or `effect-tsgo tsrs --noEmit`, not `tsc`. For Vite+, run the repository's full `vp check` command after adding both lint and format ignores. If findings appear in owned project source, report them and fix them only when the user asked for migration/cleanup. For a rule with too many findings to fix at once, offer the `ratchet-anti-slop-rule` skill from the same repository (`npx skills add K-Mistele/anti-slop --skill ratchet-anti-slop-rule`), which rolls it in one area at a time. Do not suppress rules, weaken rule severity, add unsafe casts, or mechanically launder types to make lint pass.

   When cleanup is authorized, apply `require-readable-spacing` with lint autofix, then run the repository's formatter and lint again. Confirm a second fix/format pass leaves files unchanged. Keep whitespace fixes separate from semantic edits, preserve documentation attachment and overload groups, and do not enable an entire competing formatting preset.

   Complete when checks have run, fix/format stability has been verified for authorized cleanup, and every failure is resolved or reported with its diagnostics.

8. Record provenance in `UPSTREAM.md` beside the vendored entry point: source repository, exact source commit or recoverable pristine snapshot when available, installed plugin paths, and intentional deviations. Verify that the revision identifies the actual copied assets; a package version or the current upstream HEAD alone is insufficient. If provenance cannot be established, record it as unknown rather than guessing.

   Review the final diff and report the installed path, source identity, dependency/configuration changes, and check results. Complete when the record and report describe the files actually installed and any remaining findings.
