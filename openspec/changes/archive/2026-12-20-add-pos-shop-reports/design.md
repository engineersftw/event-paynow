# Design

## Context

The Express app resolves the active shop from the signed-in session and current membership. Checkout reads up to 20 pending or received payments. PostgreSQL already stores each shop's payment reference, creation time, status, amount, description and receipt or void time. The existing `payments_shop_recent` index starts with shop ID and creation time. The localized POS views already display transaction times in Singapore time.

## Goals / Non-Goals

Reuse the existing POS session, membership, server rendering and PostgreSQL deployment. Compute a live report from the saved transaction records. The scope is one shop per report and manual POS confirmation.

## Decisions

### Bind report controls to the active shop

Add shared-shop routes `GET /reports` and `GET /reports.csv` behind the signed-in middleware. The initial navigation can resolve the current shop through the existing selection flow. Include the shop ID in generated filter forms, sort links, pagination links and the CSV URL, and check that it matches the currently authorized active shop. Require that binding for downloads. Include a current membership check in the database report read so an earlier middleware check cannot authorize a read after a committed removal. Keep report responses `Cache-Control: no-store`. URL-only shop selection would give old tabs a separate shop context from the checkout.

### Use one billing-date range for the totals and rows

Use one validated query model for dates, status, sort, direction, page and page size. Treat omitted date bounds as today in `Asia/Singapore`, and keep the resolved dates in all generated links. Convert inclusive calendar dates into a lower-inclusive and upper-exclusive timestamp range on `created_at`, ending at the next Singapore midnight. Compare against the timestamp column directly so the current index remains useful.

Aggregate in PostgreSQL using integer cents. Sum current `amount_cents` for pending and received transactions to obtain billed, and sum received transactions to obtain confirmed. Show voids in the table and export when requested. Using `received_at` as a reporting date would group confirmations by collection date. The selected billing-date model makes the confirmed total a subset of the billed total for the same period and lets historical totals update when a pending sale is later confirmed, edited or voided.

### Page and sort in the database

Use a server-rendered GET form and sortable table headers. Allowlist SQL order expressions and directions, bind the date and status values as parameters and use the unique reference to break ties. Use a fixed status ordering independent of the selected language and place missing confirmation times last. Query a bounded page with a filtered count, alongside date-range totals from the same database snapshot for that page request. Reset to page one on filter, sort or size changes and preserve state through the language form's validated return path. Provide accessible sort indicators and pagination labels. Loading the full range into the browser would move sorting and pagination costs to each device.

### Export the full filtered result

Reuse the report's shop guard, date and status predicates and ordering. Read from a consistent query snapshot in bounded batches and stream the attachment with backpressure. Release database resources on completion, errors and client disconnect. Use fixed machine-readable headers, UTF-8, two-decimal SGD values and Singapore timestamps with an explicit offset. Escape delimiter, quote and line-break characters and neutralize spreadsheet formula prefixes in user-entered descriptions, including after leading whitespace. Limit the export projection to displayed transaction fields. Exporting the table page alone would omit matching rows from the download.

## Risks / Trade-offs

- Historical figures can change after payment edits, voids or confirmations. Label the filter as billing date and explain the live totals in the report and README.
- Wide date ranges and non-indexed sorts can take longer. Reuse the shop/date index, keep page sizes bounded and verify the representative query plans with PostgreSQL test data.
- Transaction updates between page requests can shift rows. Keep a deterministic sort for unchanged data and take a single snapshot for each export.

## Migration Plan

Ship through the existing POS release workflow. The report uses existing columns and privileges. An app rollback can remove the routes without changing payment records.
