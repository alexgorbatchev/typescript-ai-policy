# typescript-ai-policy

Shared `bun fmt` and `bun lint` configurations plus a local Oxlint-compatible JS plugin enforcing codified policies for LLM-generated TypeScript.

## Shared commands

- Prerequisites: Bun 1.5.0, Node 24 and just 1.60.0.
- Install locked dependencies: `just setup`
- Check formatting, lint, types, unused code, build and coverage without changing source or retaining output: `just check`
- Apply formatting: `just fmt`; apply lint fixes and formatting: `just fix`
- Run tests with owned temporary files and process cleanup: `just test` (append Bun test arguments to select files)
- Enforce weighted package coverage and the complete runtime inventory: `just test-coverage`
- Build published files into `dist/`: `just build`; run this before `npm pack` or `npm publish`.
- Create an installable package commit: `just package-commit` (from a clean revision already on `origin/main`; builds, pushes the files npm would publish to the `package` branch, and prints the SHA). The owner's projects install this package as `github:alexgorbatchev/typescript-ai-policy#<sha>`, which needs no npm release. Never rewrite or delete the `package` branch: lockfiles refer to its commits. This is not a release: it needs no tag and no separate request.
- Print agent guidance: `just run guidance` (or `just run guidance --json`); use `just run-ai` for agent mode.
- Apply semantic fixes from source: `just fix-semantic /path/to/target`
- Lint target project: `just lint-target /path/to/target`

## Workspace map

- `src/oxlint/` -> `src/oxlint/AGENTS.md` (plugin entrypoint, oxlint config, and integration tests)
- `src/oxlint/rules/` -> `src/oxlint/rules/AGENTS.md` (individual Oxlint rule modules and rule tests)

## Policy intent & conventions

- Purpose: Enforce codified policies for LLM-generated code so that agent output is deterministic, reviewable, structurally consistent, and automatically repairable.
- Explicit types over anonymous inline shapes: Prefer inference first; ban use-site inline structural type annotations; require named declarations for explicit contracts; require owned placement for shared types.
- Steering diagnostics: Rule messages must read as direct repair instructions for an LLM agent (what is wrong, repository contract violated, required shape, target file/directory location).
- Whole-policy compatibility: Evaluate enabled policy surface as one coupled system. Report any mutually incompatible rule interactions immediately to the user.
- Sibling registry sync: Resolve `ai-registry` beside this repository's primary checkout, including when working in a linked worktree. Keep its `skills/agent/programming/references/typescript/` files (`storybook.md`, `react-development.md`, `conventions.md`, `testing.md`) synchronized whenever published guidance or contracts change.

## React Hook dependencies

- Enforce exhaustive Hook dependencies as errors in the shared policy; consumers inherit this rule.

## Tool compatibility

- `bun lint`, `bun fmt` and `bun check` run the policy. Do not add the `oxlint` or `oxfmt` packages as dependencies or import from them; the config types live in `src/oxlint/types.ts` and `src/oxfmt/types.ts`. Test Bun upgrades with the shared configs and integration suite.
- Invoke the built-ins with `--no-script`. Pass `--flavor=oxlint` or `--flavor=oxfmt` where the target may have no config file, and give a config passed by path a recognized config file name (`oxlint.config.ts`).
- Never publish a file named `oxlint.config.ts` or `oxfmt.config.ts` in the package: `bun lint` applies it to the package directory inside a consumer's `node_modules`.
- Run `fmt`, `fmt-check`, `lint`, and `fix` from the Git checkout root. These recipes pass tracked and nonignored untracked regular files explicitly to `bun fmt` and `bun lint`, preserving owned nested configurations without traversing other checkouts. Deleted files and nested Git directories are excluded; symbolic links in a file's relative path fail the check before either tool runs. Validate the file inventory before formatting the justfile as well.
- Use `just test` for test execution. Its supervisor owns `POLICY_TEST_ROOT`, temporary files, tool caches, and descendant processes through success, failure, timeout, and cancellation. Fixture helpers use that root and dispose individual repositories when their synchronous operation finishes. Do not place test artifacts outside the assigned root or inherit caller cache paths in spawned tooling.
- `just check` requires at least 90% weighted line and function coverage across runtime source under `src/`, excluding `__tests__/`, `src/oxlint/test-support/` and declaration files. Type-only modules are identified by compiler emission, not filenames. Missing runtime modules fail the gate; Bun's displayed file average is not the package metric. Scripts are excluded from production coverage.
- `unused.config.ts` maps actual package exports through the shared build entries. Fix genuine findings; do not add name exemptions or pretend private source is public API.
- Packaged-consumer tests need a separate disposable `POLICY_CONSUMER_ROOT` beneath the original OS temporary directory: Node module resolution walks past Git boundaries and otherwise finds this checkout's optional compiler peers. The supervisor owns and removes this tree after joining its children. If redirecting `TMPDIR` before launching the supervisor, first preserve the original OS temporary directory in `POLICY_CONSUMER_ROOT`. Ordinary fixtures remain under repository `.tmp`.

## Release gotchas

- Release protocol: Do not publish or push release tags without an explicit user request. Version in `package.json` and git tag must agree before tag creation. Edit GitHub Release notes after release.
- Policy tightening is major: Any change that causes an existing consumer to newly fail linting, type-checking, or config validation is a major SemVer bump.

## Shared boundaries

- Always: automatically record only standing project instructions that apply to future tasks in the narrowest applicable `AGENTS.md`; update the relevant rule in place, and clarify unclear scope or unresolved conflicts before persisting
- Never: record task history, progress, handoffs, or dated user amendments in `AGENTS.md`
- For executable behavior changes, add or update meaningful behavioral tests and apply the coverage scope and metrics in the `programming` skill.
- Select checks by affected inputs under the `programming` skill. Run the aggregate `just check` when its full scope applies or an existing protected gate requires it.
- Ask first: releases, publishing npm tags, breaking config/rule surface changes, or relaxing enforced policies
- Never: publish or push release tags without explicit user request, or leave behind mutually incompatible rule configurations

## References

- `README.md`
- `src/oxlint/AGENTS.md`
- `src/oxlint/rules/AGENTS.md`
