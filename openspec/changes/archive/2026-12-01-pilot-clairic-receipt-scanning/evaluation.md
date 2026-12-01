# Preliminary receipt evaluation

Workers AI was run independently for each model on five labelled synthetic JPEGs. The fixtures use local resizing and JPEG compression. The rollout comparison requires copies processed by Telegram and the live dev-bot check.

| Model | Usable scans | Exact grand totals | Matching line amounts | Complete item lists | Median API time | Estimated usage cost across all five attempts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Scout | 5/5 | 5/5 | 118/118 | 4/5 | 13.36 s | US$0.00371 |
| Clairic-flash | 1/5 | 1/5 | 2/118 | 1/5 | 4.46 s | US$0.01709 |
| Clairic | 1/5 | 1/5 | 2/118 | 1/5 | 10.98 s | US$0.04099 |

Failed scans count as misses. Complete item lists require every labelled name-and-amount pair with the exact multiplicity. Cost uses provider-reported billable input tokens for Clairic and neurons for Scout at public unit rates before any free allowance. API time includes unsuccessful reads and excludes Telegram delivery. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

- All three models returned the correct amounts and fees on the two-item receipt with GST, service charge and a discount. No usable scan added a false GST or service charge.
- Scout matched every line amount on the zero-GST receipt. Its row strings had nine missing and ten unexpected name-and-amount matches under strict matching. The returned receipt reconciled to SGD 25.40. The fixture labels hold the SGD 0.20 modifier separately from the item rows.
- Both Clairic variants returned HTTP 200 responses rejected by the adapter on the zero-GST, 32-, 33- and 40-row fixtures. On a focused rerun, the zero-GST item list was marked incomplete with 13 candidate rows from Flash and 12 from full Clairic against 11 labelled item rows.
- Scout matched all labelled rows on the 32-, 33- and 40-row fixtures. The preliminary results do not meet the accuracy gates for either Clairic model.

The configured Telegram token was verified to belong to the production Split bot. The actual Telegram-compressed fixture run and live dev-bot measurements remain pending a dedicated test bot.

## Pilot disposition

Closed on 2026-12-01 after the preliminary comparison. Scout remains the receipt reader. The three Telegram verification tasks were left open when the pilot ended. The draft fallback requirement was archived without syncing it to the main spec.
