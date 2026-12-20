# Tasks

## 1. Report queries

- [x] 1.1 Implement shared validation for dates, status, sorting and pagination. Verify Singapore's day boundaries, invalid calendar dates, reversed ranges and unsupported inputs in Vitest.
- [x] 1.2 Add shop-authorized PostgreSQL reads for the totals, filtered row count and sorted page. Verify cross-shop isolation, midnight boundaries, late confirmation, amount edits, voids, stable ties and date-range totals independent of status and page in PostgreSQL-backed tests.

## 2. Reports page

- [x] 2.1 Add active-shop navigation and the signed-in report route with shop-bound links and private cache headers. Verify multiple shops, direct requests, stale tabs, removed members and the existing shared-shops rollout in HTTP tests.
- [x] 2.2 Render the totals, transaction table, date and status controls, sortable headers and page-size selector in English and Simplified Chinese. Verify default 100-row pagination, alternate sizes, sort toggling, filter preservation across language changes and accessible table controls in HTTP and view tests.
- [x] 2.3 Document opening Reports, Singapore billing dates, the totals and page-size choices in the POS README. Verify the instructions against the completed page and its empty and validation states.

## 3. CSV download

- [x] 3.1 Add the shop-bound download route and bounded database read using the same filter and ordering as the table. Verify attachment headers, cross-shop access refusal, all matching rows from a later page, header-only empty exports and resource cleanup on disconnect.
- [x] 3.2 Serialize and safeguard CSV fields and document the download in the POS README. Verify the header schema, SGD and Singapore timestamp formatting, Unicode, quoted fields and spreadsheet formula neutralization with fixture exports.

## 4. Integration verification

- [x] 4.1 Run the POS build and dedicated POS CI checks with PostgreSQL. Verify checkout, recent payments, localization and shop switching remain usable alongside Reports.
