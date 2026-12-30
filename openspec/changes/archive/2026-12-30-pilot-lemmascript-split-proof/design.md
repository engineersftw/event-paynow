# Design

## Context

`apps/telegram-bots/src/commands/split-math.ts` computes equal split amounts for the summary and QR flow. The implementation uses `Math.ceil(totalCents / people)`. Existing Node tests cover representative bills and sample the overage bound. The workspace already runs pnpm and Vitest in CI.

## Goals / Non-Goals

The pilot covers the production arithmetic for equal splits, its caller assumptions, and a repeatable check for contributors. Receipt allocation and database transaction guarantees are outside the proof boundary.

## Decisions

- Annotate the production function and start with Dafny, following the documented LemmaScript workflow for existing TypeScript. This keeps the proof tied to the same function called by the bot and limits the pilot to one backend.
- Derive the input domain from the production callers. Start with integer totals up to `MAX_CENTS` (10,000,000) and integer headcounts between 2 and 100 and no greater than the bill in cents. Trace both call sites, including the stored conversation state, and establish any narrower assumption at the call site before relying on it.
- Express the result as `collectedCents = shareCents * people`, `overCents = collectedCents - totalCents`, `shareCents > 0`, and `0 <= overCents < people`. The overage bound makes the share minimal. Review the generated translation of division and ceiling with the pinned toolchain. If the translation cannot represent that operation faithfully, assess a small equivalent quotient-and-remainder implementation and check it against the JavaScript behavior before adopting it.
- Keep the existing Vitest cases and add an independent BigInt reference using integer quotient and remainder. Cover the minimum valid split, smallest supported bill for the maximum headcount, exact division and adjacent remainders, and bills at or near the cap. The reference exercises the real JavaScript implementation alongside the proof of the generated program.
- Provide `pnpm run verify` with an explicit Dafny backend and a source allowlist. Pin LemmaScript and Dafny, record regeneration steps, and track the generated baseline and proof-bearing Dafny files. Use a dedicated job in the existing GitHub Actions workflow with the workspace's frozen pnpm install. It should fail visibly on proof errors or generated drift and begin outside the required merge checks. This fits the workspace better than the upstream workflow's default npm setup.

## Risks / Trade-offs

- Dafny models mathematical numbers and JavaScript uses binary64. Review the generated arithmetic and the supported numeric bounds alongside the BigInt cross-check.
- The toolchain is a tech preview. Record extraction problems and CI runtime. Treat unsupported translation as a pilot result, and keep proof obligations intact if a change cannot be verified.
- A proof can pass under assumptions that callers fail to enforce. Review the entry points and verify that a temporary round-down implementation fails with freshly generated artifacts, so stale output alone cannot satisfy the failure test.

## Migration Plan

Run the proof on a clean checkout locally and in CI before considering it a required check. The pilot is development tooling and requires no application data migration.
