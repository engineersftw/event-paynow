# Design

## Context

`recipientHelp` is rendered under the field in `storePage` (`view.ts`) with `id="recipient-help"` and `aria-describedby` on the input. It currently reads: "Payers see this under the QR code and are asked to check it before paying. Use the name they expect, such as your business name." Banks publish that, from 6 June 2026, payers see only selected letters of the registered account name, with hidden letters shown as X; no bank publishes the masking rule, and businesses paid through a UEN show in full.

## Goals / Non-Goals

**Goals:** Steer shopkeepers to the bank-registered name; set honest expectations of what payers' banks show.

**Non-Goals:** Masking, previewing, validating against the bank, or changing saved names.

## Decisions

### Change copy only

Edit the two `recipientHelp` strings. English: "Enter the name your bank has on record for this PayNow number or UEN. Payers see it under the QR code and compare it with their banking app, which may hide some letters of an individual's name with X." Simplified Chinese gives the same meaning. The wording says "may hide" because banks differ and no rule is published, and it names no example mask so nothing in it can be wrong when banks change.

### No preview

A preview needs a masking rule that no bank publishes, and the published examples disagree with each other in places. A wrong preview would mislead payers more than none. Revisit if a bank or the banks' association publishes a rule.

### Keep it visible and short

The text stays in the existing paragraph linked by `aria-describedby`. It must wrap at 320 px with Extra large text; the existing form layout already does.

## Risks / Trade-offs

- Shopkeepers may still enter a trading name. The guidance reduces this but does not enforce it, since the POS cannot know the registered name.
- Sole-trader and individual names may be masked while business names are not. The text says "an individual's name" only, so a business shopkeeper is not told to expect masking.

## Migration Plan

Copy change; ships with the next release. No data or configuration change.
