# Design

## Context

`splitReaders` builds the readers for the inline path and the Split AI Workflow. The receipt reader sends Scout a chat request, while the voice reader also uses `RECEIPT_MODEL` for transcript-to-assignment conversion. `readScan` downloads the photo and validates the reader result through `parseScan`. The signed webhook suite injects a fixture reader, so it checks the downstream flow without measuring extraction quality.

## Goals / Non-Goals

- Pilot a typed photo extractor using the existing Workers AI binding and review flow.
- Keep receipt arithmetic in the existing integer-cent reconciliation and split code.
- Run the pilot on demand from local development. A permanent pre-production deployment, Telegram document upload and PDF support are outside the pilot scope.

## Decisions

1. Add a dedicated photo reader selector with Scout as its default and Clairic-flash and full Clairic as opt-in values. Keep the existing `RECEIPT_MODEL` override compatible with the Scout-style reader and voice assignment. A direct substitution of that setting would send Scout's request format to Clairic and change the voice path too.
2. Implement Clairic behind `ReceiptReader`. Request typed receipt fields and one list of row objects in printed order. Ask for printed line totals and preserve repeated rows. Read answer values and validity metadata, retain explicit zero, and map missing optional fields to null. Use printed GST and service charge only. Let existing reconciliation surface missing modifiers or other unexplained differences. For incomplete responses, prefer the existing Scout reader to merging results from two models, which can pair the wrong description and amount.
3. Reuse the photo bytes for fallback. Skip the Clairic call above its 4 MiB decoded image cap. Fall back on provider error, an invalid or incomplete result, a missing usable total or item list, or normalization that drops an unusable row. A usable scan with a discrepancy still gets the existing organiser review. Preserve the baseline reader's error classification and the Workflow's timeout, retry and stale-result handling.
4. Compare providers independently from a local runner that calls authenticated Workers AI before measuring the Telegram dev flow with fallback enabled. Otherwise, Scout could mask Clairic misses. Keep live calls out of required CI and test the adapter deterministically with synthetic responses. Record billed usage and wall time by provider and fallback outcome. Keep photos and extracted content out of application logs, Workflow inputs and CI artifacts.
5. Use the documented `wrangler dev` and tunnel approach with a dedicated test bot token, a private test chat and a local configuration. Register the test webhook at `/webhook/split` using a separate secret. Use local conversation state, the inline scan path and direct QR sends. Keep production D1, Durable Objects, Workflow, Queue and Telegram credentials out of the dev configuration. Cover background delivery and retries with the Workers Workflow tests.

## Risks / Trade-offs

- Typed answers can still omit rows or return a plausible but wrong amount. Compare against human labels and keep receipt review as the user checkpoint.
- A second provider call increases latency and cost. Measure p50 and p95 from photo submission to review and report cost per usable scan including fallback. Clairic bills image tokens on each pass.
- Long receipts can exceed a provider's row capacity. Verify the hosted endpoint against the bot's 40-item limit, including 32-, 33- and 40-row cases. Treat incomplete results as fallback candidates and record any silent omissions as evaluation failures. Verify the 4 MiB boundary independently.

## Migration Plan

1. Run the same labelled Telegram-compressed photos through Scout, Flash and full Clairic from the local runner, using synthetic or consented receipts. Include poor lighting, skew, long receipts, wrapped names, repeated items, quantities, discounts, and absent, zero and nonzero fees. Use the temporary dev bot to check Flash with Scout fallback through actual Telegram messages.
2. Include a Sultan Prata Corner fixture or a synthetic equivalent. Expect SGD 25.40 grand total, GST 0.00, absent service charge and repeated drinks kept separate. Account for the SGD 0.20 modifier once, either through extraction or the existing correction flow. An unaccounted modifier must surface as a reconciliation difference.
3. Report exact grand-total and line-amount accuracy, complete receipts, missing and duplicate rows, falsely added charges, organiser corrections, fallback rate, latency and billed usage. A candidate qualifies for a separate production rollout decision only if exact grand totals, exact line amounts and row completeness meet or exceed Scout on the same labelled set and the candidate adds no false GST or service charges. Record whether corrections, latency and cost support the switch.
4. Keep Scout selected in production during the pilot. Verify that selecting Scout in the dev configuration restores the baseline. Remove the test webhook and stop the tunnel when verification is complete.

## References

- [Workers AI Clairic model documentation](https://developers.cloudflare.com/workers-ai/models/clairic/)
- [Workers AI Clairic-flash model documentation](https://developers.cloudflare.com/workers-ai/models/clairic-flash/)
- [Cloudflare's receipt evaluation and row extraction announcement](https://blog.cloudflare.com/open-clairic/)
