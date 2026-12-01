# Tasks

## 1. Receipt reader

- [x] 1.1 Implement the typed Clairic adapter. Verify synthetic answers map to the existing scan shape with repeated rows, printed line totals, explicit zero and missing charges. Test invalid and incomplete answers.
- [x] 1.2 Add photo reader selection and Scout fallback through the common reader factory. Test the default and both opt-in models, the image size boundary, provider and response failures, single review delivery, failed-scan recovery and independent voice configuration. Document the selector and compatibility in the README.

## 2. Local evaluation and Telegram verification

- [ ] 2.1 Document the local evaluation and temporary dev bot procedure in `docs/testing.md`. Prepare labelled Telegram-compressed fixtures, including a Sultan Prata Corner equivalent and receipts near the 40-item limit. Verify each fixture's expected rows, amounts, charges and reconciliation outcome.
- [ ] 2.2 Run all three providers independently from the local evaluation runner on the same labelled fixtures. Record exact amounts, missing and duplicate rows, false charges, timings and billed usage. Record whether the accuracy gates passed.
- [ ] 2.3 Run Flash with Scout fallback through a dedicated dev bot using a temporary tunnel and local state. Verify receipt review through Telegram and measure organiser corrections, fallback rate, latency and cost per usable scan. Verify switching the dev reader to Scout and remove the test webhook and tunnel.

## 3. Integration verification

- [x] 3.1 Run the build, Biome and both Vitest projects. Verify the signed webhook journey covers zero GST and an unexplained modifier, and confirm that Workflow and inline scans enter the same review flow.
