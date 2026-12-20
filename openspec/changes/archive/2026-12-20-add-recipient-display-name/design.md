# Design

## Context

`stores` holds `display_name` (the shop's in-app name), the PayNow proxy and, per shop, membership. `payments` snapshots `merchant_name`, `proxy_type`, `proxy_value` when issued, so the payment page and QR never change with later edits. The settings form (`storePage`, `saveStore`) is shared by solo mode (`owner_id`) and shared shops. The payment page is `paymentPage` in `view.ts`.

## Goals / Non-Goals

**Goals:** One required, shopkeeper-entered name shown under the QR; consistent with the snapshot model; old shops keep trading.

**Non-Goals:** Checking the name against the bank, putting it in the QR payload, reports, or blocking existing shops.

## Decisions

### A separate `recipient_name`, not the shop name

`display_name` can be an internal label ("Counter 2"). The recipient name is what payers should recognise (a business or person), and it may be in another language or spelling. Add `stores.recipient_name text` and `payments.recipient_name text`, both nullable, with a check of 1 to 80 characters when present. Migration `0007` only adds columns, so the previous release keeps working and rollback is safe.

### Required in the form, optional in the data

The form requires the field (`required`, `maxlength=80`, server check after trim) and both save paths (`saveShop`, `saveStore`, `createShop`) store it. The column stays nullable so existing shops need no backfill. Until such a shop saves the field, `issue()` snapshots null, the payment page omits the name and note, and checkout shows a notice linking to `/store`. Sales are not blocked: stopping live shops at deploy time for a presentation field is the larger harm. This is a decision for review.

### Snapshot at issue time

`issue()` copies `stores.recipient_name` into `payments.recipient_name` in the same insert, as it does for `merchant_name`. A replacement QR after an amount edit keeps the stored value. Reports and CSV are unchanged.

### Placement and copy

On a pending PayNow payment (not frozen or inactive), render below the QR and replacement note: a large wrapped `<p class="recipient">` with the escaped name, followed by the localized note, then the existing bank-check note and Mark as received. English note: "Check that you are paying {name} before you pay." Placing the note right under the name keeps both on the screen the payer looks at. Chinese copy is added alongside. The name is `overflow-wrap:anywhere` so long names wrap at 320 px.

## Risks / Trade-offs

- The recipient name is shopkeeper-typed and unverified, so it can be wrong or misleading. It is a prompt for payers, not proof of identity. The note's wording avoids claiming verification.
- Existing shops show no assurance until a shopkeeper fills in the field. The checkout notice drives that, and a later change could make it blocking.
- A required new field makes saving unrelated settings fail for old shops until they add it. The error says which field is missing.

## Migration Plan

Run migration `0007` (two nullable columns) before or with the new release. No backfill. Rolling back the code leaves the columns unused.
