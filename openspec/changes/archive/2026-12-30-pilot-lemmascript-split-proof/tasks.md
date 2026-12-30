# Tasks

## 1. Verify the production calculation

- [x] 1.1 Pin LemmaScript and Dafny and add the source allowlist and root `pnpm run verify` script. Confirm that the pinned toolchain resolves the bot workspace and runs the explicitly selected Dafny backend.
- [x] 1.2 Trace both `splitEqually` callers, record the supported input domain, annotate the production function, and check the generated arithmetic and proof. Regenerate with a temporary round-down mutation and confirm the verifier rejects it for a failed postcondition, then restore the production code and confirm verification passes.
- [x] 1.3 Add the independent BigInt boundary cross-check to the existing split-math Node suite and run that suite. Document the proof assumptions, the generated and maintained files, and the regeneration command in the repository's testing guide.

## 2. Add the CI check

- [x] 2.1 Add an advisory GitHub Actions job using the frozen pnpm install, pinned Dafny, and the local proof command. Confirm the job configuration fails on a proof error or regenerated artifact drift and needs no application secrets or services.
- [x] 2.2 Exercise the full setup from a clean checkout, including a successful proof and a deliberately stale generated artifact that fails the check. Record proof runtime and any toolchain limitations for review.

The clean snapshot passed with a frozen install and took 3.4 seconds for `pnpm run verify`, including the shared package build. A stale baseline failed the check even when the proof passed. A regenerated round-down mutation failed the no-undercollection postcondition. LemmaScript 0.6.26 required excluding the unrelated username regex from extraction and Dafny 4.11.0 required an explicit lemma for multiplying the ceiling bounds by a positive divisor. The TypeScript calculation needed only annotations.
