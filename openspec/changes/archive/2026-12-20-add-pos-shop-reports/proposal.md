# Proposal

## Why

Shopkeepers need to review daily takings and reconcile transactions beyond the checkout's recent payments list. A shop report gives them a date-range summary and a CSV they can use outside the POS.

## What Changes

- Add a Reports page for the selected shop, defaulting to today in Singapore time.
- Show total billed and confirmed amounts across the selected billing dates. A confirmation recorded later counts toward the original billing date.
- Filter transactions by an inclusive From and To date range and by Pending, Confirmed or Voided status. The status filter applies to the transaction table and CSV.
- Let shopkeepers sort transactions by column and choose the page size. Default to 100 transactions per page.
- Download all matching transactions in the selected sort order as a CSV.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` gains shop-level reporting, transaction filtering, sorting, pagination, totals and authorized CSV export.

## Impact

The POS Express routes, PostgreSQL repository, localized views, POS documentation and PostgreSQL-backed CI tests are affected. The report reads existing payment and membership records.
