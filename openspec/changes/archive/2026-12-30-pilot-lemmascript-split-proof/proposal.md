# Proposal

## Why

The Split PayNow Bot rounds each equal share up so it can collect enough to cover the bill. Existing tests exercise examples and sampled inputs. A proof of the production calculation would check the rounding rule across the supported input domain and show what adopting LemmaScript costs in this workspace.

## What Changes

- Pilot LemmaScript with Dafny on the production `splitEqually` function, with contracts tied to the existing bill-split requirement.
- Cross-check JavaScript results near rounding boundaries and the supported amount cap against an independent integer calculation in Vitest.
- Add a reproducible local proof command and a dedicated, initially advisory GitHub Actions check. Verify that a known incorrect rounding change fails.

## Capabilities

### New Capabilities

- `formal-verification` — Reproducible verification of selected production functions and reporting of proof failures in CI.

### Modified Capabilities

None. The existing `bill-split-bot` requirement provides the behavioral contract for the pilot.

## Impact

Split bot arithmetic and its Node tests, root pnpm tooling, Dafny proof artifacts, and GitHub Actions CI.
