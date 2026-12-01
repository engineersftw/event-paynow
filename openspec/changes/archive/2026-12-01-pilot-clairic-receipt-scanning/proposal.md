# Proposal

## Why

Split PayNow Bot relies on Llama 4 Scout to read receipt photos. Cloudflare Clairic can extract typed fields and line-item rows, which may improve scan completeness and reduce organiser corrections.

## What Changes

- Make Clairic-flash and full Clairic selectable for receipt photos. Compare them with Scout from a local evaluation runner, then verify Flash through a temporary Telegram dev bot.
- Fall back to Scout when the selected Clairic reader cannot return a usable receipt. Preserve the existing review, reconciliation and manual-total flow.
- Evaluate all three models on the same labelled Telegram-compressed receipts. Use exact amounts and row completeness as production rollout gates, with correction rate, latency and cost per usable scan reported alongside them.
- Keep production on Scout until a separate configuration change is approved based on the evaluation. The pilot uses local development and a temporary tunnel.

## Capabilities

### New Capabilities

### Modified Capabilities

- `bill-split-bot` gains a fallback for receipt photos when an alternate reader is selected, with safeguards for incomplete results and printed charges.

## Impact

The change touches Split bot model configuration, the photo reader shared by inline and Workflow scans, and the testing documentation. Voice assignment keeps its existing model configuration. Receipt photos continue to be processed in memory.
