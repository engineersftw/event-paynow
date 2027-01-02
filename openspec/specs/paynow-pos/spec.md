# paynow-pos Specification

## Purpose

Give shopkeepers a browser-based checkout for issuing fixed-amount PayNow QRs at a physical counter and recording when they receive payment.

## Requirements

### Requirement: Shopkeepers sign in and access their own store

The POS SHALL offer Google sign-in and sign-out. It SHALL restrict shop settings, checkout, payment records and QR images, payment actions, and invitation creation to authenticated members of the relevant shop. All members of a shop SHALL have the same permissions within it.

#### Scenario: Returning shopkeeper signs in
- **WHEN** a shopkeeper signs in again with the same Google account
- **THEN** the POS recognizes their existing shop memberships and shows checkout and recent payments for the selected shop

#### Scenario: A session ends
- **WHEN** the shopkeeper signs out or their session expires
- **THEN** the POS requires sign-in for subsequent protected requests

#### Scenario: Shopkeeper requests another store's payment
- **WHEN** a signed-in shopkeeper requests payment details or a QR, or attempts to update a payment for a shop they do not belong to
- **THEN** the POS denies access without disclosing the payment or changing its status

### Requirement: Shopkeepers configure a PayNow destination

The POS SHALL let each signed-in user create multiple shops and become a member of each shop they create. Each shop SHALL have its own display name and PayNow proxy using a Singapore mobile number or UEN. The POS SHALL require a validly formatted proxy before issuing a QR and ask the shopkeeper to confirm that the destination is registered for PayNow.

#### Scenario: Store setup is required
- **WHEN** a signed-in shopkeeper with no shop memberships opens checkout
- **THEN** the POS prompts for shop setup before enabling Generate

#### Scenario: The shopkeeper changes the payee
- **WHEN** a member saves a new PayNow destination for the active shop
- **THEN** new payments for that shop use the new destination and previously issued payments retain their original destination

#### Scenario: The shopkeeper adds a second shop
- **WHEN** a shopkeeper enters valid settings and creates another shop
- **THEN** the new shop is selected, has its own settings and empty payment history, and is available alongside the first shop in the switcher

### Requirement: Checkout generates a fixed-amount PayNow QR

For a PayNow sale, the POS SHALL accept a positive SGD amount with up to two decimal places within the supported range. Generate SHALL create a pending payment in PostgreSQL before displaying a scannable SGQR PayNow QR containing the configured destination, fixed SGD amount and unique reference. The screen SHALL show the amount, reference and payment status.

#### Scenario: Generate a QR for a sale
- **WHEN** the shopkeeper enters 12.50 and selects the PayNow action
- **THEN** the POS displays the pending payment and a QR that decodes to the configured PayNow destination, SGD 12.50 and that payment's reference

#### Scenario: Invalid amount
- **WHEN** the shopkeeper submits a blank, zero, negative, over-limit or over-precision amount
- **THEN** the POS shows an amount error and creates no payment

#### Scenario: The same submission is retried
- **WHEN** the original generation request is repeated after a double-click or interrupted response, including after a later edit or void
- **THEN** the POS returns the current state of the original payment under the same reference and creates no duplicate

#### Scenario: A submission is reused with different inputs
- **WHEN** a repeated generation request changes the method, amount or normalized description from the original submission
- **THEN** the POS reports a conflict and leaves the transaction intact

### Requirement: Shopkeepers record receipt manually

The POS SHALL offer a Mark as received button below the pending PayNow payment's QR. Any member of the shop SHALL be able to record receipt. The action SHALL record the authenticated member and receipt time and transition the payment to received once. The POS SHALL describe the status as a shopkeeper-recorded confirmation and give the shopkeeper a way to start the next sale.

#### Scenario: Shopkeeper confirms the bank credit
- **WHEN** the shopkeeper sees the credit in their banking app and selects Mark as received on the current pending transaction
- **THEN** the POS persists and displays the received status and retires the active checkout QR

#### Scenario: A receipt action is repeated
- **WHEN** the shopkeeper retries the action on a payment already marked as received
- **THEN** the POS returns the received state with the original receipt time

#### Scenario: Receipt is submitted for an old amount or a voided transaction
- **WHEN** the shopkeeper selects Mark as received from a page shown before an amount edit or void
- **THEN** the POS shows the latest state and does not mark the transaction as received

#### Scenario: A different shop member confirms receipt
- **WHEN** a member confirms receipt for a pending payment created by another member
- **THEN** the POS records the confirming member's account and shows the received status to members of the shop

### Requirement: POS data persists in a dedicated PostgreSQL database

The POS SHALL use its own PostgreSQL database for accounts, sessions, shops, memberships, invitations, and payment records. It SHALL let members reopen recent pending and received payments for their selected shop after reloading or signing in again.

#### Scenario: Checkout resumes after a reload
- **WHEN** the shopkeeper reopens a pending payment after refreshing the page
- **THEN** the POS shows the latest saved amount and matching QR under the same reference

#### Scenario: Storage is unavailable
- **WHEN** PostgreSQL cannot persist a new payment, amount edit, void, or receipt confirmation
- **THEN** the POS shows a retryable error and displays success only after persistence is confirmed

### Requirement: Operators can release the production POS from GitHub Actions

The POS SHALL provide a dedicated, manually dispatched GitHub Actions workflow for releasing `main` to the production Cloudflare Container. Only one production POS release SHALL be active at a time.

#### Scenario: Operator dispatches a production release
- **WHEN** an authorized operator dispatches the POS workflow on `main` with the production environment configured
- **THEN** the workflow uses the selected `main` commit and targets the configured POS Worker and hostname

#### Scenario: A pull request or another branch is used
- **WHEN** a pull request runs its checks or the deployment workflow is dispatched against a branch other than `main`
- **THEN** the run does not obtain production credentials, apply production migrations, or deploy the POS

#### Scenario: A release is already running
- **WHEN** an operator dispatches another POS release during an active production release
- **THEN** the active release is allowed to finish and the runs do not overlap

### Requirement: POS database migrations gate deployment

The release workflow SHALL apply pending POS migrations to its dedicated Supabase PostgreSQL database before publishing a new Worker version. After migrating, it SHALL grant the configured runtime login the POS table and column privileges and verify those privileges using the runtime connection. A migration or runtime privilege failure SHALL stop deployment.

#### Scenario: New database or pending migration
- **WHEN** the workflow starts against the configured database with unapplied migrations
- **THEN** it applies them in order and proceeds to deployment only after migration and runtime grant verification succeed

#### Scenario: Migration fails
- **WHEN** the migration command exits unsuccessfully
- **THEN** the release fails before publishing a Worker version

#### Scenario: Release is retried after migrations were applied
- **WHEN** an operator reruns a release whose database migrations already succeeded
- **THEN** the workflow skips recorded migrations, reapplies and verifies runtime grants, and can proceed to deployment

#### Scenario: Runtime access cannot be verified
- **WHEN** the configured runtime credentials cannot connect or do not have the privileges the POS requires
- **THEN** the release fails before publishing a Worker version

### Requirement: Production releases report public POS readiness

After publishing, the workflow SHALL check public `/healthz` on the configured hostname and serving storefront. It SHALL fail unless the endpoint returns success and reports the deployed commit within a bounded retry period. The endpoint SHALL return `OK` and report the running build in `X-POS-Build`, using the production commit SHA or `dev` when no build is configured. Placement query parameters SHALL have no effect on storefront selection.

#### Scenario: Container becomes ready
- **WHEN** the deployed POS responds successfully at its public health endpoint and reports the deployed commit
- **THEN** the workflow reports a successful release

#### Scenario: The public readiness check fails
- **WHEN** the deployed POS fails to respond successfully within the retry period
- **THEN** the workflow reports that publication occurred and public readiness failed

#### Scenario: An older build is still serving
- **WHEN** the public health endpoint responds successfully but reports a different build than the deployed commit for the whole retry period
- **THEN** the workflow fails and names the build that is live and the commit that was deployed

#### Scenario: The new build appears after a short delay
- **WHEN** the endpoint reports an older build at first and the deployed commit before the retry period ends
- **THEN** the workflow reports a successful release

#### Scenario: A local run reports no release
- **WHEN** the POS runs outside a release
- **THEN** `/healthz` responds `OK` and reports the build as `dev`

#### Scenario: A caller includes a placement query
- **WHEN** a caller requests public health with a placement query parameter
- **THEN** the health request uses the same storefront selection as plain `/healthz`

### Requirement: Checkout accepts an optional transaction description

The POS SHALL accept an optional plain-text description of up to 120 characters after trimming surrounding whitespace. It SHALL persist the description and show it to shop members on the payment detail and recent payments list when present. The POS SHALL keep the description private to the shop's authenticated views and authorized report download.

#### Scenario: A described sale is created
- **WHEN** the shopkeeper creates a PayNow sale with a valid description and a member of the shop reopens it later
- **THEN** the POS displays the stored description as text and the QR still carries the standard PayNow reference

#### Scenario: The description is omitted
- **WHEN** the description is blank or whitespace only, or an existing sale predates descriptions
- **THEN** the POS shows the sale without a description

#### Scenario: The description exceeds the limit
- **WHEN** the shopkeeper submits a description longer than 120 characters after trimming
- **THEN** the POS shows an error, preserves the entered form values, and creates no payment

### Requirement: The shopkeeper can correct a pending amount

The POS SHALL let a shop member edit the amount of a pending transaction using the same amount validation as checkout. It SHALL save the amount and replacement QR together and keep the original transaction reference, payee destination, and description.

#### Scenario: A pending amount is corrected
- **WHEN** a member changes SGD 12.50 to SGD 10.00 on the current payment detail page
- **THEN** the detail and home page show SGD 10.00 and the POS serves a QR for SGD 10.00 under the same reference
- **AND** the POS tells the shopkeeper to use the new QR in place of any previously displayed copy

#### Scenario: An invalid correction is submitted
- **WHEN** a member submits an invalid amount
- **THEN** the POS shows an amount error and preserves the saved amount and QR

### Requirement: The shopkeeper can void a pending transaction

The POS SHALL let a shop member confirm voiding a pending transaction. It SHALL retain the record, mark its detail as voided, retire its QR and payment actions, and exclude it from the home page's recent payments before applying the list limit.

#### Scenario: A pending transaction is voided
- **WHEN** a member confirms voiding a pending transaction
- **THEN** it disappears from the home page, its detail remains accessible to shop members, and its QR is unavailable from the POS
- **AND** the POS explains that voiding records the change in the POS and cannot cancel a PayNow transfer

#### Scenario: A void is retried
- **WHEN** a member retries voiding a transaction already voided
- **THEN** the POS shows the existing voided outcome without recording another transition

### Requirement: Pending payment actions guard against conflicting changes

The POS SHALL allow amount changes and voiding only on pending transactions of a shop the acting shopkeeper belongs to. A stale pending action SHALL report a conflict and show the latest transaction state without applying the stale action.

#### Scenario: Another shopkeeper or a finalized transaction is targeted
- **WHEN** a user attempts to change the amount of or void a transaction for a shop they do not belong to, to change the amount of a received or voided transaction in their shop, or to void a received transaction in their shop
- **THEN** the POS denies the action, leaves the record intact, and does not disclose the transaction to a non-member

#### Scenario: Two different actions use the same pending state
- **WHEN** an amount edit, void, or receipt confirmation races with a different action from the same pending state
- **THEN** at most one action changes the record and the losing action cannot overwrite the winner

### Requirement: Checkout accepts optional shop tags

A PayNow or Cash sale SHALL accept zero to ten tags of up to 40 characters each. Any shop member SHALL be able to select existing tags or create new tags inline. The picker SHALL suggest only the active shop's tags on focus and while typing. Tag names SHALL be trimmed and matched without regard to case. The POS SHALL save the tags with the sale and keep them visible only in authorized shop views and exports.

#### Scenario: A shopkeeper adds labels at checkout
- **WHEN** a shopkeeper focuses the Tags field and types a partial label
- **THEN** the POS suggests existing tags on focus and filters the suggestions as the shopkeeper types
- **AND** the shopkeeper can select or remove multiple tags with touch or keyboard and create a tag when there is no matching name

#### Scenario: A tag already exists with different capitalization
- **WHEN** shopkeepers save sales using the same tag name with different casing or surrounding whitespace
- **THEN** both sales use the same shop tag and each sale displays it once

#### Scenario: A tagged sale is saved or retried
- **WHEN** a shopkeeper submits a tagged PayNow or Cash sale and retries the same original submission
- **THEN** the POS returns the same sale without creating duplicate tag links or reverting later edits
- **AND** a cancelled or rejected draft creates neither a sale nor its new tags

#### Scenario: An untagged payment is viewed
- **WHEN** a shopkeeper opens the details or Recent payments for an existing sale or one saved without tags
- **THEN** the POS displays the payment without tags

### Requirement: Shopkeepers can edit sale descriptions and tags

Any member of an active shop SHALL be able to edit or clear the description and tags on a pending or confirmed payment. Edits SHALL use checkout's validation and tag picker and save both fields together. The POS SHALL preserve the amount, status, reference, QR and attribution. A stale edit SHALL show a conflict and preserve the latest saved details.

#### Scenario: A shopkeeper corrects a confirmed sale
- **WHEN** a member edits the description and adds or removes tags on a confirmed sale
- **THEN** the changes appear in payment details, Recent payments, Reports and its CSV
- **AND** the original sale amount, receipt attribution, and payment status remain the same

#### Scenario: The payment cannot be edited
- **WHEN** a member targets a voided sale or an inactive shop, or the account no longer has access to the selected shop
- **THEN** the POS rejects the edit without saving new tags or disclosing details to a non-member

#### Scenario: A newer edit or void wins
- **WHEN** a details form is submitted after another shopkeeper changes its saved details or voids the payment
- **THEN** the POS reports a conflict and does not overwrite the latest state

### Requirement: Shopkeepers can filter reports by payment tags

Reports SHALL show each sale's current tags and offer a tag filter scoped to the active shop. A row SHALL match when it satisfies the date and status filters and carries at least one selected tag. An empty tag selection SHALL show all matching rows. The selected tags SHALL persist across paging, sorting and language changes. Header totals SHALL continue to cover the selected dates.

#### Scenario: A payment matches several tags
- **WHEN** an operator filters by multiple tags and a payment carries more than one selected tag
- **THEN** the report lists the payment once
- **AND** pagination and CSV export use the same filtered set

### Requirement: Shopkeepers can choose the POS language

The POS SHALL offer a keyboard-accessible language switch for English, Simplified Chinese, Malay and Tamil before and after sign-in. It SHALL remember the selected language in the same browser across reloads, return visits, and sign-out and sign-in. English SHALL be the default when no supported preference is available.

#### Scenario: First visit without a saved language
- **WHEN** a shopkeeper opens the POS without a saved language preference or with an unsupported preference
- **THEN** the POS opens in English and offers English, 简体中文, Bahasa Melayu and தமிழ் as language options

#### Scenario: Language is selected before Google sign-in
- **WHEN** a shopkeeper selects 简体中文 on the POS sign-in page, signs in with Google, and later signs out or reopens the site in the same browser
- **THEN** the POS continues to use Simplified Chinese until the shopkeeper selects another language or clears the preference

#### Scenario: Language changes while viewing a payment
- **WHEN** a shopkeeper selects a different language from a payment detail page
- **THEN** the POS displays that payment in the selected language without applying a payment action

#### Scenario: Malay and Tamil preferences persist
- **WHEN** a visitor chooses Bahasa Melayu or தமிழ், signs in, reloads checkout and signs out
- **THEN** the chosen language remains active throughout and on the next visit in that browser

### Requirement: POS screens and feedback use the selected language

The POS SHALL localize its landing page, navigation, profile, shop management, reports, sign-in and store setup, checkout, tags and recent payments, payment details, statuses and confirmations, and user-facing validation and errors. Page titles, accessible names and descriptions, and the document language SHALL match the selection. Transaction dates and times SHALL use the selected locale and Singapore time.

#### Scenario: The shopkeeper uses the counter in Chinese
- **WHEN** a shopkeeper in Simplified Chinese opens checkout, generates a QR, and edits, voids, or records receipt of a payment
- **THEN** the POS shows the relevant controls, status text, confirmation copy, and dates in Simplified Chinese, with accessible QR text in the same language

#### Scenario: The shopkeeper encounters an error
- **WHEN** sign-in fails, an amount is invalid, a payment is unavailable or stale, or a save fails
- **THEN** the POS explains the problem and available next action in the selected language

#### Scenario: A visitor opens the localized landing page
- **WHEN** the visitor chooses Bahasa Melayu or தமிழ்
- **THEN** the document language is respectively `ms-SG` or `ta-SG` and the social preview locale is respectively `ms_SG` or `ta_SG`
- **AND** the landing page, preview title, description and image alternative text use that language

#### Scenario: The counter updates in Malay or Tamil
- **WHEN** a shopkeeper using Malay or Tamil records cash or generates a PayNow QR and confirms receipt through in-place navigation
- **THEN** the updated controls, accessible names, payment status and feedback remain in the chosen language

#### Scenario: A member switches from Malay to Tamil on a filtered report
- **WHEN** the member changes language while viewing a report filtered by date, status and tags
- **THEN** the same results and totals appear with Tamil labels and Singapore timestamps formatted for Tamil
- **AND** exporting the same results preserves the CSV columns and values

### Requirement: Locale changes preserve transaction data

The POS SHALL preserve transaction amounts in SGD, input validation, PayNow references and QR payloads, and the contents of store names, recipient names, tags and descriptions across languages.

#### Scenario: The same pending payment is shown in both languages
- **WHEN** a shopkeeper switches between any two supported languages while viewing a pending payment
- **THEN** the displayed currency and amount, store name, recipient name, tags, description and PayNow reference are preserved
- **AND** the QR decodes to the same destination, fixed amount, and reference

### Requirement: Shop members can invite another user

Any shop member SHALL be able to generate a one-time invite link for that shop that expires after 24 hours, from Store settings. The recipient SHALL sign in with Google and explicitly accept the invitation. Acceptance SHALL grant the same permissions as existing members, including editing shop settings, operating payments, inviting others, and managing shopkeepers.

#### Scenario: A new member accepts
- **WHEN** a signed-in user opens a valid invitation and accepts after seeing the shop name
- **THEN** the shop appears in their switcher and the user can operate it with the same permissions as the member who created the link

#### Scenario: The recipient starts signed out
- **WHEN** a signed-out recipient opens the invitation and completes Google sign-in
- **THEN** the POS returns them to the invitation confirmation without consuming it during sign-in

#### Scenario: A link is opened, reused, or expired
- **WHEN** a link is opened without acceptance, or acceptance is attempted after the link expired or was redeemed
- **THEN** opening alone leaves the invitation available until expiry, and expired or redeemed links grant no access and show a localized unavailable message

#### Scenario: The same link is accepted concurrently
- **WHEN** two different signed-in accounts attempt to accept one valid link at the same time
- **THEN** at most one account gains membership from that link

#### Scenario: An existing member opens the invitation
- **WHEN** an existing member opens a valid invitation for their shop
- **THEN** the POS offers access to the shop without consuming the link or creating another membership

#### Scenario: A member creates a link
- **WHEN** a member uses "Invite a shopkeeper" in Store settings
- **THEN** the POS shows the one-time link on the Store settings page for that shop

### Requirement: The POS header uses one row in landscape

When expanded in landscape orientation, the POS SHALL align the logo, shop name, navigation links, shop dropdown, Profile link, text size and language controls on one row whenever those items are present. At widths where the row cannot fit, overflow SHALL be reachable within the header by touch and keyboard. The page SHALL fit the viewport horizontally.

#### Scenario: A shopkeeper rotates the device
- **WHEN** a shopkeeper rotates from portrait to landscape on an authenticated page with the header expanded
- **THEN** the header items align on one row and continue to provide their usual navigation and actions

#### Scenario: Long labels exceed the available width in landscape
- **WHEN** a shopkeeper opens a narrow landscape viewport with the header expanded, Extra large text and long shop names
- **THEN** the header remains on one row, all links and controls can be reached, and the shop and preference dropdowns open without clipping

### Requirement: Shopkeepers can collapse the checkout header

Signed-in checkout and the payment page SHALL offer a header toggle at every screen size. The POS SHALL start expanded by default and remember the choice in the current browser across sales, payments and reloads, using one preference for both pages. When collapsed, the page SHALL remove the header bar and show an icon-only Show header control at the top right, keeping the shop name visible and clear of the control. Both states SHALL support touch and keyboard operation with labels in the selected POS language.

#### Scenario: A shopkeeper needs more room while entering a sale
- **WHEN** the shopkeeper activates Hide header with an amount, description and payment method entered
- **THEN** the white header bar and divider disappear without reserving a row, navigation leaves keyboard traversal, and the checkout cards move up
- **AND** the sale inputs, current shop and validation messages are preserved without submitting a sale or navigating away

#### Scenario: The shopkeeper restores navigation
- **WHEN** the shopkeeper activates the floating Show header icon using touch or keyboard
- **THEN** the full navigation, including available shop, Profile, language and text size controls, is usable again and the sale draft is intact

#### Scenario: A shopkeeper starts another sale
- **WHEN** the shopkeeper hides the header and reloads checkout or returns to checkout after a payment
- **THEN** checkout opens collapsed in that browser
- **AND** after Show header is selected, subsequent checkouts open expanded

#### Scenario: The header choice follows the shopkeeper to the payment page
- **WHEN** the shopkeeper hides the header at checkout and generates a QR, or opens a payment from Recent payments
- **THEN** the payment page opens with the header collapsed
- **AND** showing the header there makes checkout open expanded afterwards

#### Scenario: A payment of any status is opened
- **WHEN** a pending, received, voided, cash or inactive-shop payment is opened
- **THEN** its page offers the same Hide header and Show header control and applies the stored choice

#### Scenario: A different page or browser is opened
- **WHEN** a browser with a collapsed header opens the public home, reports, settings, shop selection, the void confirmation or Profile
- **THEN** that page shows its regular header without the toggle
- **AND** another browser with no preference starts checkout and the payment page expanded

#### Scenario: The preference cannot be read or saved
- **WHEN** browser storage is unavailable or contains an unsupported value
- **THEN** the page starts expanded and the shopkeeper can still hide and restore the header on the page

#### Scenario: Collapsed checkout is viewed on a narrow screen
- **WHEN** checkout or the payment page is collapsed at 320 CSS pixels wide with Extra large text
- **THEN** the icon has a localized accessible name and a touch target at least 44 by 44 CSS pixels
- **AND** the icon stays clear of the shop name, headings, amount and form controls without introducing horizontal scrolling

### Requirement: Checkout uses compact spacing above the sale form

Checkout SHALL place the sale card within 1 rem of the expanded header. The New sale card SHALL use less top and bottom padding than the standard card style while retaining its horizontal padding. Collapsing the header SHALL reclaim its space without obscuring the sale card or Recent payments or introducing horizontal page scrolling.

#### Scenario: A tablet is used in landscape
- **WHEN** checkout opens at 1024 by 600 CSS pixels with Standard text
- **THEN** the gap between the header and the sale card is at most 16 CSS pixels
- **AND** hiding the header moves the amount field higher while leaving Show header reachable

#### Scenario: The viewport is narrow
- **WHEN** checkout is viewed at 320 CSS pixels wide with Extra large text
- **THEN** both toggle states keep the sale form and toggle reachable without sideways page scrolling

#### Scenario: A shopkeeper enters a new sale
- **WHEN** the New sale card is shown with either header state
- **THEN** its top and bottom padding are no more than 1 rem and the form controls remain usable

### Requirement: Checkout uses the full content width

Signed-in checkout SHALL give the sale card the full width of the checkout content area. Wider layouts SHALL put the amount and description in one column, and the payment method and submit button in a second column. Narrow layouts SHALL stack those groups. When present, Recent payments SHALL appear below the sale card and use the same content width.

#### Scenario: A shopkeeper uses a tablet or desktop
- **WHEN** checkout opens at 768 CSS pixels wide or wider with Standard text
- **THEN** the sale card fills the available content width and the form groups appear side by side
- **AND** Recent payments starts below the sale card and aligns with both of its edges

#### Scenario: The layout has limited space
- **WHEN** checkout opens at 320 CSS pixels wide with Extra large text
- **THEN** the amount, description, payment method and submit button are reachable in that order without horizontal scrolling
- **AND** Recent payments follows the sale card

### Requirement: Checkout offers a sale calculator

Signed-in checkout SHALL offer a small calculator icon button beside Amount when a new sale can be entered. The button SHALL open a modal with a decimal keypad and addition, subtraction, multiplication and division. The modal SHALL support touch and keyboard use, contain focus while open and use labels in the selected POS language.

#### Scenario: A shopkeeper totals several items
- **WHEN** the shopkeeper opens the calculator and enters 4.80 + 2.35 + 1.10
- **THEN** the calculator shows a total of SGD 8.25

#### Scenario: A shopkeeper multiplies by quantity
- **WHEN** the shopkeeper calculates 3.75 × 4
- **THEN** the calculator shows SGD 15.00

#### Scenario: The modal is used on a narrow screen
- **WHEN** a shopkeeper opens the calculator at 320 CSS pixels with Extra large text
- **THEN** the keypad and modal actions are reachable without horizontal scrolling
- **AND** the checkout controls behind the modal cannot receive focus until the modal closes

### Requirement: The calculator applies a valid amount to the sale draft

Applying a valid calculator result SHALL replace the sale Amount with the total rounded to the nearest cent, with half cents rounded up, and dismiss the modal. The POS SHALL preserve the other draft fields and SHALL NOT create a sale until the regular checkout action is submitted. Cancellation SHALL leave the draft intact.

#### Scenario: The shopkeeper applies a valid total
- **WHEN** the shopkeeper selects Apply amount for SGD 8.25
- **THEN** the modal closes, Amount contains 8.25 and focus returns to the calculator button
- **AND** the selected payment method and description remain as entered

#### Scenario: A result contains a fraction of a cent
- **WHEN** the shopkeeper calculates 1.01 ÷ 2
- **THEN** the payable preview is SGD 0.51 and Apply amount transfers 0.51

#### Scenario: A result cannot be used
- **WHEN** a calculation is incomplete, divides by zero or produces a rounded total outside the checkout amount range
- **THEN** the calculator prevents applying the result and leaves Amount intact
- **AND** the shopkeeper can correct or clear the calculation

#### Scenario: The shopkeeper cancels
- **WHEN** the shopkeeper dismisses the modal using Cancel or Escape
- **THEN** the modal closes, focus returns to the calculator button and the existing Amount is unchanged

### Requirement: Shopkeepers can navigate the counter flow in one page

Signed-in checkout and payment details SHALL support in-place navigation for opening a recent payment and starting a new sale. Supported transitions SHALL keep the app frame mounted, update the URL and title, and move focus to the destination heading. Direct visits, refreshes and browser Back and Forward SHALL work on the same URLs. The original links and forms SHALL still work when client navigation is unavailable.

#### Scenario: A shopkeeper reopens a recent payment
- **WHEN** a shopkeeper selects a Recent payments link with client navigation available
- **THEN** the authorized payment view replaces checkout without a new document load
- **AND** Back returns to checkout and Forward reopens the payment through current server authorization

#### Scenario: A shopkeeper starts the next sale
- **WHEN** a shopkeeper selects New sale from a payment
- **THEN** the app displays a fresh sale form and the current recent payments for the active shop without a new document load
- **AND** the shared header preference and localized controls remain usable

#### Scenario: A direct or fallback visit
- **WHEN** a shopkeeper refreshes, opens a payment link in a new tab or uses checkout without client navigation
- **THEN** the same URLs render full pages and the normal server form flow remains available

### Requirement: Checkout shows server-confirmed sale updates in place

With client navigation available, Generate PayNow QR, Record cash received and Mark as received SHALL show progress immediately and render the server-confirmed result in place. The successful action response SHALL provide the updated view without a follow-up page GET. Existing shop boundaries, validation, duplicate submission protection and payment status rules SHALL apply.

#### Scenario: A shopkeeper creates or receives a sale
- **WHEN** a shopkeeper submits a supported sale action
- **THEN** the app shows localized progress and prevents another submission while saving
- **AND** the successful response shows the stored result and its canonical URL without loading a new document
- **AND** PayNow shows the QR and recipient details only after the sale exists, while Cash shows confirmed receipt without a QR

#### Scenario: A draft is rejected
- **WHEN** the server rejects invalid sale input
- **THEN** checkout remains open with the localized error and the draft amount, description and payment method intact

#### Scenario: A write has an uncertain outcome
- **WHEN** connectivity fails before the app receives the result of a sale action
- **THEN** the app says it could not confirm the outcome and retains the draft or payment reference for recovery
- **AND** the app never resubmits automatically, and retrying a sale creation with the original submission identifier cannot create a duplicate

#### Scenario: The account or active shop changes
- **WHEN** a session expires, access is lost or a submitted action targets a previously selected shop
- **THEN** the app honors the server's sign-in or access response and does not present stale payment data as current

### Requirement: Users choose an active shop

The POS SHALL offer a switcher listing only shops the signed-in user belongs to, show the active shop, and remember the selection for the signed-in session. The active shop name SHALL be larger than the adjacent navigation links and link to the active shop's checkout. With shared shops enabled, the header SHALL offer an icon-only shop dropdown with a localized Switch shop tooltip and accessible name, listing only active shops. The full shop list SHALL show every shop of the user, including inactive ones marked Inactive, as a full-width button with clear spacing between buttons, marking the active shop. Checkout, its recent payments, and shop settings SHALL operate in that shop. Payment and settings submissions SHALL stay bound to the shop shown when the form was rendered.

#### Scenario: A user has several shops
- **WHEN** a user signs in with several shops and no active selection
- **THEN** the POS offers a shop choice before showing checkout
- **AND** switching shops and refreshing show the selected shop's settings and recent payments

#### Scenario: A user has one shop or no shops
- **WHEN** a signed-in user has no active selection
- **THEN** the POS opens their sole shop if there is one, or offers shop creation if they have none

#### Scenario: A form is submitted after the active shop changes
- **WHEN** a shopkeeper switches shops in one tab and submits an old checkout or payment action in another tab
- **THEN** the POS reports that the shop changed without applying the submission to either shop

#### Scenario: A sale is made after switching shops
- **WHEN** a shopkeeper switches to another shop and generates a QR from its checkout
- **THEN** the QR uses that shop's PayNow destination and the sale appears only in that shop's history

#### Scenario: The shopkeeper wants another shop
- **WHEN** a shopkeeper opens the header dropdown by touch, pointer or keyboard
- **THEN** it lists their active shops, marks the active one when present, and ends with an All shops link to `/shops`
- **AND** each shop on the full shop list, active or inactive, can be tapped as a button at least 44 px high

#### Scenario: The shopkeeper selects a different shop directly
- **WHEN** a shopkeeper selects another shop from the dropdown
- **THEN** that shop becomes active for their session and its checkout opens
- **AND** a selection submitted after membership is revoked is rejected without changing the active shop

#### Scenario: The shopkeeper returns to checkout
- **WHEN** a shopkeeper activates the active shop's name from a payment detail, report or settings
- **THEN** the POS opens checkout at the home URL for the active shop without submitting a transaction

#### Scenario: The shop dropdown is unavailable
- **WHEN** a visitor is signed out or shared shops are disabled
- **THEN** the header omits the shop dropdown

#### Scenario: The shop menu is opened on a narrow screen
- **WHEN** a shopkeeper opens the menu at 320 px with Extra large text or with more entries than fit on screen
- **THEN** shop names remain readable and the choices and final link can be reached without sideways page scrolling

### Requirement: Existing shops and payments survive the membership migration

Every existing shop SHALL become selectable by its original account, which SHALL be enrolled as a full member. Existing payments SHALL remain in the same shop with their references, status, amounts, descriptions, receipt attribution, and saved QR payloads intact.

#### Scenario: A shopkeeper returns after the upgrade
- **WHEN** the original account signs in and opens a saved payment link
- **THEN** the POS can reopen that payment through an authorized shop context with its original reference, saved details, and applicable actions
- **AND** a non-member opening the same link receives no shop or payment details

### Requirement: Language is chosen from a compact dropdown

The POS SHALL present the language choice as one dropdown at the top right of every page, signed in or not, with a globe icon and a short label of the current language (`EN` for English, `中` for Simplified Chinese, `MS` for Malay and `TA` for Tamil). The options SHALL be named in their own language (English, 简体中文, Bahasa Melayu, தமிழ்). The dropdown SHALL be operable by keyboard and have an accessible name in the selected language.

#### Scenario: The shopkeeper opens the dropdown
- **WHEN** a shopkeeper opens the language dropdown on a phone-width screen
- **THEN** it lists English, 简体中文, Bahasa Melayu and தமிழ் with the current one marked, and the header shows only the globe and the current short label while it is closed

#### Scenario: The shopkeeper changes language
- **WHEN** a shopkeeper selects a different language
- **THEN** the POS reloads the same page in that language, as the existing language rules require

### Requirement: Store settings list the shop's shopkeepers

When shared shops are enabled, Store settings SHALL list every member of the shop with their Google name and email (or "Shopkeeper" until that account signs in again) and the date they joined, mark the current user, and offer the invite link action. The header SHALL no longer carry an "Invite a shopkeeper" link.

#### Scenario: A member views shopkeepers
- **WHEN** a member opens Store settings
- **THEN** the page shows the shop's members with name, email and join date, marks the current user as "You", and offers "Invite a shopkeeper"

### Requirement: Shop members can remove shopkeepers and leave

Any member SHALL be able to remove another member, and to leave the shop themselves, after a confirmation step bound to the shop shown when the form was rendered. The last remaining member SHALL NOT be removable and SHALL NOT be able to leave. The change SHALL take effect at once, and payment history SHALL be kept.

#### Scenario: A member removes another member
- **WHEN** a member confirms removal of another member
- **THEN** that person no longer sees the shop in their switcher and cannot open its checkout, settings or payments, even from a session where it was active
- **AND** payments they recorded as received keep their history

#### Scenario: A member leaves
- **WHEN** a member with other members in the shop confirms Leave
- **THEN** they lose access to the shop and land on their next shop, the shop choice or shop creation

#### Scenario: The last member
- **WHEN** only one member remains
- **THEN** Remove and Leave are not offered, and a forged request to remove or leave is refused without changing membership

#### Scenario: The shop changed in another tab
- **WHEN** a removal is submitted after the active shop changed
- **THEN** the POS reports that the shop changed and does not remove anyone

### Requirement: Shop members can open the active shop report

With shared shops enabled, the POS SHALL offer Reports in the active shop's navigation to all its members. Each report and CSV request SHALL require sign-in and current membership in the requested active shop. Report controls generated for a shop SHALL stay bound to that shop. Both responses SHALL be private and non-cacheable.

#### Scenario: A shopkeeper opens Reports
- **WHEN** a member selects Reports from the active shop's navigation
- **THEN** the POS shows the shop name, totals, transactions and report controls for that shop

#### Scenario: Report access is no longer authorized
- **WHEN** an unauthenticated user, a non-member or a removed member requests a report or CSV
- **THEN** the POS returns no report totals or transaction data

#### Scenario: An old report tab targets a previous shop
- **WHEN** a member switches shops and uses a report or export link bound to the former shop
- **THEN** the POS asks them to reopen Reports without returning rows or totals for either shop

### Requirement: Reports filter transactions by Singapore billing date and status

The report SHALL default both dates to today in Singapore and include billing times from the start of From through the end of To in Singapore time. The report SHALL offer All statuses, Pending, Confirmed and Voided. Confirmed SHALL mean a transaction the POS records as Received.

#### Scenario: The shopkeeper filters a date range
- **WHEN** a member selects From and To dates and a status
- **THEN** the table includes only transactions billed on or between those dates in Singapore time whose current status matches the selection
- **AND** a transaction at midnight starting the From date is included and one at midnight after the To date is excluded

#### Scenario: The shopkeeper selects Voided
- **WHEN** a member filters for Voided
- **THEN** the report displays matching voided records with their saved amounts and descriptions

#### Scenario: A filter is invalid
- **WHEN** the user supplies an invalid calendar date, a From date after To, or an unsupported status
- **THEN** the POS reports a localized validation error and returns no expanded report or CSV data

### Requirement: Reports show billed and confirmed totals for the selected dates

The POS SHALL display Total billed and Total confirmed in SGD above the table for the entire selected billing date range. Total billed SHALL sum the current amounts of pending and received payments. Total confirmed SHALL sum the amounts of received payments. Status selection, sort order and pagination SHALL leave these totals unaffected.

#### Scenario: A sale is confirmed after its billing date
- **WHEN** a payment billed on Monday is confirmed on Tuesday
- **THEN** the payment adds to Monday's confirmed total after confirmation and contributes nothing to Tuesday's confirmed total

#### Scenario: Payments include an edited pending sale and a voided sale
- **WHEN** the selected range contains a pending sale changed from SGD 12.50 to SGD 10.00, a confirmed SGD 7.25 sale and a voided SGD 5.00 sale
- **THEN** the report shows SGD 17.25 billed and SGD 7.25 confirmed even when the table is filtered to Voided

#### Scenario: The selected dates have no transactions
- **WHEN** a member selects a range with no matching billing dates
- **THEN** both totals are SGD 0.00 and the report shows its empty state

### Requirement: Reports support sortable columns and configurable pagination

The table SHALL default to 100 rows per page and offer page sizes of 25, 50, 100 and 250. It SHALL support ascending and descending sorting by billed time, reference, amount, status and confirmation time across matching transactions. It SHALL default to newest billed first and use a stable order for ties.

#### Scenario: A result spans several pages
- **WHEN** a member navigates a report with 150 matching transactions using the default page size
- **THEN** the first page contains 100 rows and the second page contains 50 rows, with no gaps or overlaps for unchanged data

#### Scenario: The shopkeeper changes the ordering or page size
- **WHEN** a member changes the sort order or page size
- **THEN** the table returns to the first page, retains the date and status filters and uses the selected ordering or size

#### Scenario: The displayed language changes
- **WHEN** the member switches between English and Simplified Chinese while viewing a report
- **THEN** the POS translates report labels, controls, status text and feedback and preserves filters, sort and page selection

### Requirement: Shopkeepers can download the filtered report as CSV

The POS SHALL download a UTF-8 CSV attachment with every transaction matching the current date, status and tag filters in the selected order, independent of the table page and page size. It SHALL include reference, description, amount in SGD, status, billed time and confirmation time, followed by the creator, the confirming member and the voiding member as `created_by`, `confirmed_by` and `voided_by`, each by Google name only ("Shopkeeper" when the person has no stored name) and never by email, with stable headers and Singapore timestamps. The POS SHALL preserve these column positions and append `payment_method` with stable values of `paynow` or `cash`, followed by a `tags` column containing a JSON array of tag names or an empty cell for untagged sales.

#### Scenario: A CSV is downloaded from a later page
- **WHEN** the user downloads a filtered report while viewing its second page
- **THEN** the CSV includes every matching transaction once in the chosen order and excludes other shops' transactions

#### Scenario: Descriptions contain spreadsheet-sensitive text
- **WHEN** a matching description contains commas, quotes, line breaks, Chinese text or leading spreadsheet formula syntax
- **THEN** the CSV preserves the field structure and text encoding and spreadsheet software treats formula-like descriptions as text

#### Scenario: The filter matches no transaction rows
- **WHEN** the member downloads a report with no matching transactions
- **THEN** the POS downloads a CSV containing its header row

#### Scenario: Who acted is exported
- **WHEN** the member downloads a report with sales created by one shopkeeper and confirmed or voided by another
- **THEN** each row carries the creator and the confirming or voiding member in the new columns, and a sale with nobody recorded has empty cells

#### Scenario: A person has an email but no name
- **WHEN** a recorded person has a stored email and no stored name
- **THEN** the CSV shows "Shopkeeper" and does not contain the email

#### Scenario: A profile name looks like a formula
- **WHEN** a person's Google name begins with `=`, `+`, `-` or `@`
- **THEN** the CSV treats it as text, with the same quoting rules as descriptions

#### Scenario: Cash and PayNow sales are exported
- **WHEN** a member downloads a report containing Cash and PayNow sales
- **THEN** the `payment_method` column contains `cash` and `paynow` respectively, with all existing columns in their existing positions

#### Scenario: Tags contain punctuation or non-Latin text
- **WHEN** a shopkeeper exports sales whose tags contain commas, quotes, Chinese text or formula-like strings
- **THEN** the CSV preserves each tag as text inside its payment row without changing the field boundaries

### Requirement: Sales record who created and voided them

The POS SHALL record the signed-in account that creates a sale and the account that voids it, in the same atomic write as the change itself, so a lost race records nobody. Sales that predate this requirement SHALL have no creator or voider. The existing record of who confirmed receipt SHALL be kept.

#### Scenario: A shopkeeper creates a sale
- **WHEN** a shop member generates a PayNow QR or records Cash received for a new sale
- **THEN** the sale records that member as its creator

#### Scenario: A repeated checkout submission
- **WHEN** the same checkout form is submitted twice
- **THEN** the sale keeps the creator recorded by the first submission

#### Scenario: A shopkeeper voids a pending sale
- **WHEN** a member voids a pending sale
- **THEN** the sale records that member as the one who voided it
- **AND** a void that loses a race against receipt records nobody

### Requirement: The payment page shows who acted

The payment page SHALL show, to members of the shop, who created the sale, who received it and who voided it, each with the date already shown where one exists. A person SHALL appear by their Google name, else their email, else "Shopkeeper". A line SHALL be omitted when nobody is recorded for it. The names and emails SHALL NOT appear in the QR payload or the description.

#### Scenario: A received sale
- **WHEN** a member opens a sale that one shopkeeper created and another received
- **THEN** the page shows "Created by" with the first and "Received by" with the second

#### Scenario: A voided sale
- **WHEN** a member opens a voided sale
- **THEN** the page shows "Created by" and "Voided by"

#### Scenario: An older sale
- **WHEN** a member opens a sale made before creators were recorded
- **THEN** no "Created by" line is shown and the rest of the page is unchanged

#### Scenario: An account without a profile
- **WHEN** the person has no stored name or email
- **THEN** the page shows "Shopkeeper"

#### Scenario: The language changes
- **WHEN** the page is shown in Simplified Chinese
- **THEN** the labels are in Chinese and the names and emails are unchanged

### Requirement: Reports show who created, confirmed and voided each sale

The report table SHALL show, for each transaction, who created it, who confirmed it and who voided it, using the same name, email or "Shopkeeper" wording as the payment page (the CSV differs, see the download requirement) and leaving a cell empty when nobody is recorded. The columns SHALL NOT change the report totals, filters, sort options or pagination.

#### Scenario: A report lists several shopkeepers
- **WHEN** a member opens a report containing sales created, confirmed and voided by different members
- **THEN** each row shows the matching people, and a sale made before creators were recorded shows no creator

#### Scenario: The language changes
- **WHEN** the member switches to Simplified Chinese
- **THEN** the column headings are in Chinese and the names and emails are unchanged

### Requirement: The POS home URL introduces the app to signed-out visitors

A signed-out request for the POS home page SHALL receive a public landing page. It SHALL explain that shopkeepers enter an SGD amount, show a fixed-amount PayNow QR, verify the bank credit and record receipt manually. It SHALL also explain that shops can record physical cash received. The page SHALL offer an accessible Google sign-in action and use the selected POS language, including English by default.

#### Scenario: A shopkeeper discovers the app
- **WHEN** a visitor opens `/` without a signed-in session
- **THEN** the POS returns the product explanation and a Google sign-in action in the initial HTML
- **AND** the visitor can read the explanation without a shop or access to any transaction data

#### Scenario: Reports are available
- **WHEN** the landing page is served with shared shops enabled
- **THEN** it mentions reviewing and exporting shop transactions

#### Scenario: A visitor changes language
- **WHEN** a signed-out visitor switches to Simplified Chinese
- **THEN** the landing page returns in Simplified Chinese with the explanation, language control and working sign-in action

#### Scenario: A shopkeeper opens the POS after signing in
- **WHEN** an authenticated shopkeeper opens the same home URL
- **THEN** checkout, shop selection or store setup opens according to their existing account and active shop

#### Scenario: A private link is opened signed out
- **WHEN** a signed-out visitor opens a protected POS URL
- **THEN** the POS requires sign-in and returns no private shop or transaction data

### Requirement: The POS uses the scan-and-check logo

The POS SHALL use the plum scan-and-check PayNow POS logo in the common site header and the mark as the browser tab icon. The home link SHALL have the accessible name PayNow POS and the branding SHALL fit on narrow screens.

#### Scenario: A visitor views the product on a phone
- **WHEN** the landing page loads on a 360 px wide screen
- **THEN** the logo, language control and sign-in action fit the page without horizontal scrolling

#### Scenario: A shopkeeper uses the signed-in app
- **WHEN** a shopkeeper opens checkout or another signed-in POS page
- **THEN** the same PayNow POS logo is visible and the home link opens the POS home URL

### Requirement: The public POS landing page has a social preview

The initial landing-page HTML SHALL include a canonical link and Open Graph title, description, type, site name, locale, URL, image, image size and image alt text. The page URL and image URL SHALL be absolute and use the configured POS origin. The branded preview image SHALL be publicly fetchable from that origin without sign-in.

#### Scenario: A crawler requests the home URL
- **WHEN** a social crawler fetches the canonical URL without cookies or JavaScript
- **THEN** the response has an English PayNow POS preview with a summary of the shop checkout and a branded landscape image
- **AND** a request to that image URL succeeds with the declared image type and dimensions

#### Scenario: The POS runs at a configured origin
- **WHEN** the POS generates social metadata for its configured public origin
- **THEN** the canonical link and Open Graph page and image URLs match that origin even if the request sends a different Host header

#### Scenario: An authenticated page is opened
- **WHEN** a shopkeeper opens checkout, a report or a transaction detail
- **THEN** the POS keeps shop and transaction data out of Open Graph metadata

### Requirement: Shopkeepers can enlarge the POS text

The POS SHALL offer a keyboard-accessible text size control on every page, before and after sign-in, with three choices: Standard, Large (125%) and Extra large (150%). The chosen size SHALL scale all text and text-sized spacing together, and the page SHALL stay usable without sideways page scrolling on a 320 px wide screen at every size. Standard SHALL follow the browser's own font-size setting and apply when no valid choice is saved.

#### Scenario: First visit without a saved size
- **WHEN** a shopkeeper opens the POS without a saved text size or with an unsupported value
- **THEN** the POS shows Standard text and marks Standard as the current choice

#### Scenario: The shopkeeper picks a larger size
- **WHEN** a shopkeeper selects Extra large on any page
- **THEN** the same page reloads with all its text at 150%, with checkout, payment details, reports and settings still usable
- **AND** the control shows Extra large as current

#### Scenario: The size does not change payments
- **WHEN** a shopkeeper changes the text size while viewing a pending payment
- **THEN** the POS shows the same amount, reference and QR, with the QR unchanged in size, and applies no payment action

#### Scenario: A narrow screen at the largest size
- **WHEN** a shopkeeper uses Extra large text on a 320 px wide screen
- **THEN** the header, forms and buttons stay readable and reachable without sideways scrolling of the page

### Requirement: The text size is remembered in the browser

The POS SHALL remember the chosen text size in the same browser across reloads, return visits, and sign-out and sign-in. It SHALL NOT store the choice on the server or against an account.

#### Scenario: The size is remembered
- **WHEN** a shopkeeper who chose Large signs out, signs in again, or reopens the site in the same browser
- **THEN** the POS shows Large text from the first page, including the sign-in page

#### Scenario: Another browser
- **WHEN** the same shopkeeper signs in from a different browser
- **THEN** that browser shows Standard text until a size is chosen there

### Requirement: Shopkeepers can record cash received at checkout

Checkout SHALL offer PayNow and Cash as a keyboard-accessible radio group with PayNow selected for a new sale. One submit button SHALL show the action for the selected method. A shop SHALL complete the existing PayNow destination setup before using either method. Submitting Cash SHALL save one confirmed sale with its amount, optional description, reference, confirmation time and acting shopkeeper. Cash SHALL carry no PayNow payload or QR.

#### Scenario: A new checkout defaults to PayNow
- **WHEN** a shopkeeper opens a fresh checkout
- **THEN** PayNow is selected and the single submit button says Generate PayNow QR
- **AND** submitting a valid amount creates a pending PayNow sale and displays its QR

#### Scenario: A shopkeeper switches the selected method
- **WHEN** the shopkeeper selects Cash, then switches back to PayNow using the toggle
- **THEN** the button reads Record cash received for Cash and Generate PayNow QR for PayNow
- **AND** changing the selection preserves the entered amount and description and creates no sale until submission

#### Scenario: A shopkeeper records physical cash received
- **WHEN** a shopkeeper selects Cash, enters SGD 12.50 and activates Record cash received
- **THEN** the POS opens the saved Cash sale as received with the amount, reference, confirmation time and acting shopkeeper
- **AND** the detail offers a way to start the next sale and provides no QR, amount edit, void or receipt action

#### Scenario: A shop has yet to configure a PayNow destination
- **WHEN** a shopkeeper without a configured shop opens checkout or attempts a Cash submission directly
- **THEN** the POS prompts for the existing shop setup and records no sale

#### Scenario: A Cash submission is retried or reused
- **WHEN** the same checkout submission is retried with the same method, amount and normalized description
- **THEN** the POS returns the same sale and confirmation time
- **AND** if that submission is reused with a different method, amount or description, the POS reports a conflict and preserves the original sale

#### Scenario: An invalid or stale Cash submission is received
- **WHEN** a shopkeeper submits invalid Cash inputs, submits from a previous active shop, or attempts to submit without authorization
- **THEN** the POS returns the appropriate validation or access response and records no sale
- **AND** a checkout redisplayed for an invalid amount or description retains Cash and the entered values

#### Scenario: The checkout submission has an invalid payment selection
- **WHEN** the payment method is missing, unsupported or repeated in a submission from the toggle form
- **THEN** the POS returns a validation error and records no sale

#### Scenario: Someone requests a QR for a confirmed Cash sale
- **WHEN** a shop member requests the Cash sale's QR image URL directly
- **THEN** the POS returns no QR image

### Requirement: Shop records and reports identify the payment method

The POS SHALL show the localized payment method on recent payments, detail and report rows. Existing sales SHALL be classified as PayNow. Confirmed Cash sales SHALL contribute to billed and confirmed report totals on their billing date, using the existing status and date rules.

#### Scenario: A shop has both Cash and PayNow sales
- **WHEN** a member opens payment history or a report for the shop
- **THEN** Cash and PayNow rows identify their method, and Cash appears as confirmed in the report
- **AND** billed and confirmed totals include the Cash amount once each for the billing date

#### Scenario: A previously issued PayNow sale is reopened after upgrade
- **WHEN** the shopkeeper opens a PayNow record that predates payment method tracking
- **THEN** it is labeled PayNow and retains its original reference, status, amount and QR behavior

### Requirement: Shopkeepers can view their profile and sign out

The POS SHALL show an icon link with a localized Profile label in the signed-in header. The link SHALL open the private, non-cacheable `/profile` page for the current account. Account identity and Sign out SHALL appear in the profile content, outside the shared header. Sign out SHALL use smaller text than the displayed account name and remain operable by pointer and keyboard.

#### Scenario: A shopkeeper checks who is signed in
- **WHEN** a signed-in shopkeeper opens Profile, including before selecting or setting up a shop
- **THEN** the page displays their own Google display name as plain text

#### Scenario: Profile information is incomplete
- **WHEN** the signed-in account has no stored display name, or has neither a stored name nor email
- **THEN** the profile displays the email if present or the localized Shopkeeper label

#### Scenario: A signed-out visitor requests the profile
- **WHEN** a visitor without a valid session requests `/profile`
- **THEN** the POS offers sign-in without exposing any account identity or sign-out control
- **AND** Profile is absent from the signed-out header

#### Scenario: The shopkeeper signs out from Profile
- **WHEN** a shopkeeper activates Sign out from Profile
- **THEN** their session ends and the POS returns to the public landing page

#### Scenario: A shopkeeper adjusts profile preferences
- **WHEN** a shopkeeper changes the language or text size while viewing Profile
- **THEN** the POS keeps them on Profile and applies the selected preference

#### Scenario: The profile is viewed with extra large text
- **WHEN** a shopkeeper with a long account name views Profile at 320 px with Extra large text
- **THEN** the name and Sign out remain readable and reachable without sideways page scrolling

### Requirement: Shopkeepers can reset a shop's sales

With shared shops enabled, Store settings SHALL offer Reset sales for the active shop. Activating it SHALL open a confirmation page that states the action is permanent and cannot be undone, and SHALL delete nothing until the shopkeeper submits the shop's exact name there. A confirmed reset SHALL delete every payment of that shop, of any status and method, and SHALL keep the shop, its PayNow destination, its shopkeepers and other shops' payments. Afterwards recent payments, reports and CSV exports for the shop SHALL be empty.

#### Scenario: The shopkeeper resets the sales
- **WHEN** a shopkeeper opens Reset sales, types the shop's exact name and confirms
- **THEN** all payments of that shop are deleted and checkout shows no recent payments
- **AND** the shop's settings, shopkeepers and other shops' payments are unchanged

#### Scenario: The confirmation is missing or wrong
- **WHEN** the shopkeeper submits an empty or different name, or opens the confirmation page and leaves
- **THEN** no payment is deleted and the page explains what to enter

#### Scenario: The shop changed after the confirmation page opened
- **WHEN** the active shop or the shopkeeper's membership changed before the confirmation is submitted
- **THEN** the POS reports that the shop changed and deletes nothing

#### Scenario: A reset is requested without being signed in or as a non-member
- **WHEN** a visitor, or a user who is not a member of the shop, submits a reset
- **THEN** it is refused and no payment is deleted

### Requirement: Shopkeepers can deactivate and reactivate a shop

With shared shops enabled, Store settings SHALL offer Deactivate shop for an active shop and Reactivate shop for an inactive one. Shops SHALL be active by default, including existing shops. An inactive shop SHALL be left out of the header shop dropdown, SHALL stay listed on `/shops` marked Inactive, and SHALL be selectable there. While inactive, the shop SHALL remain readable (checkout page, recent payments, payment details, reports, CSV, Store settings and shopkeepers) and its name, destination and shopkeepers SHALL remain editable, but the POS SHALL refuse to create, edit, receive or void any payment in it.

#### Scenario: The shopkeeper deactivates a shop
- **WHEN** a shopkeeper activates Deactivate shop in Store settings
- **THEN** the shop is marked inactive and no longer appears in the header dropdown
- **AND** it still appears on `/shops` marked Inactive

#### Scenario: The shopkeeper explores an inactive shop
- **WHEN** a shopkeeper selects an inactive shop on `/shops`
- **THEN** checkout shows that the shop is inactive without the sale form, and recent payments, payment details, reports and Store settings remain viewable

#### Scenario: A transaction is attempted in an inactive shop
- **WHEN** a payment, cash sale, amount edit, receipt or void is submitted for an inactive shop, including from a form rendered before it was deactivated
- **THEN** the POS refuses it with a message that the shop is inactive and changes nothing

#### Scenario: The shopkeeper reactivates a shop
- **WHEN** a shopkeeper activates Reactivate shop in Store settings of an inactive shop
- **THEN** checkout accepts transactions again and the shop returns to the header dropdown

#### Scenario: Existing shops after migration
- **WHEN** the migration runs on a database with shops
- **THEN** every existing shop is active

### Requirement: The payment page leads with the amount and description

The payment page SHALL show, after the shop name, the amount and then the transaction description when one exists, before any other detail. The status, payment method and reference SHALL appear together in one group after the QR code when the page shows a QR, and directly after the amount and description when it does not. The QR code, payment actions and the content of every detail SHALL be unchanged.

#### Scenario: A pending PayNow sale is opened on a phone
- **WHEN** a shopkeeper opens a pending PayNow payment at 320 px width
- **THEN** the amount and, if present, the description appear above the QR code
- **AND** the status, payment method and reference appear below the QR code

#### Scenario: A sale has no description
- **WHEN** the payment has no description
- **THEN** the QR code follows the amount directly and no empty description space remains

#### Scenario: A payment without a QR is opened
- **WHEN** a received, cash, voided or inactive-shop payment is opened
- **THEN** the amount and description come first, followed by the status, payment method and reference

#### Scenario: Actions stay reachable
- **WHEN** a pending payment is shown
- **THEN** Mark as received, Edit amount and Void remain available after the QR code, and the page does not scroll sideways at 320 px with Extra large text

### Requirement: Shops have a name shown to payers

Each shop SHALL have a recipient name, shown to payers, entered by a shopkeeper in Store settings and when a shop is created. The field SHALL be required, between 1 and 80 characters after trimming, and SHALL accept the same text in any language the POS supports. It SHALL be separate from the shop's display name. The field SHALL carry localized help text that asks for the name the bank has on record for the shop's PayNow number or UEN, and explains that payers compare it with their banking app, which hides some letters of an individual's name. Saving settings or creating a shop without it SHALL be refused with the entered values kept.

#### Scenario: A shopkeeper creates a shop
- **WHEN** a shopkeeper submits shop settings with a valid recipient name
- **THEN** the shop is created with that name

#### Scenario: The recipient name is missing or too long
- **WHEN** a shopkeeper submits settings with an empty, blank or over-length recipient name
- **THEN** the POS shows an error, saves nothing, and keeps what was entered

#### Scenario: A shop created before this change has no recipient name
- **WHEN** a shopkeeper opens checkout for a shop without a recipient name
- **THEN** checkout still accepts sales and shows a notice that links to Store settings
- **AND** the next settings save requires the name

#### Scenario: The shopkeeper reads the guidance
- **WHEN** a shopkeeper opens Store settings or shop creation in English or Simplified Chinese
- **THEN** the help text under the field asks for the bank-registered name and says payers' banking apps may hide some letters of an individual's name
- **AND** the help text is linked to the field for assistive technology

#### Scenario: The help text is read on a small screen with large text
- **WHEN** the form is shown at 320 px with Extra large text
- **THEN** the help text wraps and the page does not scroll sideways

### Requirement: The payment page shows the recipient name below the QR

A pending PayNow payment page SHALL show the recipient name saved on the payment directly below the QR code, with a localized note asking the payer to check they are paying the correct recipient before paying. The name SHALL be recorded on the payment when it is issued and SHALL NOT change when the shop's name is edited later. The name SHALL be escaped wherever it is rendered. A payment issued without a recipient name SHALL show neither the name nor the note.

#### Scenario: A payer is shown the recipient
- **WHEN** a shopkeeper opens a pending PayNow payment for a shop with a recipient name
- **THEN** the name appears below the QR code with a note to check the recipient before paying

#### Scenario: The name is edited after the QR was issued
- **WHEN** a shopkeeper changes the recipient name after issuing a payment
- **THEN** the earlier payment still shows the name it was issued with and new payments show the new name

#### Scenario: The name contains markup
- **WHEN** the recipient name includes characters such as `<` or `&`
- **THEN** the page shows them as text

#### Scenario: A legacy payment or shop has no recipient name
- **WHEN** a pending payment has no recorded recipient name
- **THEN** the page shows the QR as before without the name or the note

#### Scenario: The page is viewed on a small screen with large text
- **WHEN** a payment with a long recipient name is shown at 320 px with Extra large text
- **THEN** the name wraps, stays below the QR, and the page does not scroll sideways

### Requirement: Resetting a shop's sales is recorded

When a shopkeeper confirms Reset sales, the POS SHALL record the time and the confirming account on the shop in the same transaction that deletes the payments, replacing any earlier record. Store settings SHALL show the recorded time in Singapore time and the shopkeeper's name, falling back to their email and then the localized Shopkeeper label, in the selected language. A shop that has never been reset SHALL show nothing. A refused or failed reset SHALL leave the record unchanged.

#### Scenario: A shopkeeper resets a shop
- **WHEN** a shopkeeper confirms Reset sales
- **THEN** the shop's payments are deleted and Store settings shows when it happened and who did it

#### Scenario: A shop has never been reset
- **WHEN** a shopkeeper opens Store settings for a shop that has never been reset
- **THEN** no reset record is shown

#### Scenario: The record is shown in another language
- **WHEN** a shopkeeper opens Store settings in Simplified Chinese
- **THEN** the record appears in Chinese with the time in Singapore time

#### Scenario: A second reset replaces the record
- **WHEN** another shopkeeper later resets the same shop
- **THEN** Store settings shows the later time and that shopkeeper

#### Scenario: A reset is refused
- **WHEN** the confirmation name does not match, the shop has changed, or the account is not a member
- **THEN** no payment is deleted and the reset record is unchanged

#### Scenario: The restricted production login performs every write
- **WHEN** the POS runs with the restricted runtime database login
- **THEN** sales, edits, receipts, voids, cash sales, deactivation, settings changes, shop creation and selection, reset, member removal, reports, CSV export, Store settings and the profile page all work

### Requirement: A release replaces a container running an older build

When the POS Worker has a release build configured, it SHALL check the build reported by the running container's health endpoint before serving requests with it. If the reported build differs from the configured release build, or the container reports none, the Worker SHALL stop that container and start a new one with the current configuration, once per mismatch, and serve requests from the new container. The Worker SHALL NOT restart a container whose reported build matches, SHALL NOT restart when no release build is configured, and SHALL NOT loop if a restarted container still reports a different build.

#### Scenario: A release is deployed while the old container is warm
- **WHEN** a request reaches the Worker after a release and the running container reports an older build
- **THEN** the container is replaced, the request is served by the new container, and the health endpoint reports the released build

#### Scenario: The container already runs the released build
- **WHEN** the running container reports the configured release build
- **THEN** it is not restarted and requests are served as before

#### Scenario: The container reports no build
- **WHEN** the running container's health response has no build header, as an older image would not
- **THEN** it is treated as a mismatch and replaced

#### Scenario: No release build is configured
- **WHEN** the Worker runs without a release build, such as a local or manual run
- **THEN** a running container is never restarted for its build

#### Scenario: The replacement still reports the wrong build
- **WHEN** a freshly started container still reports a different build
- **THEN** the Worker serves it without restarting again and logs that the build did not match, so the release's own build check can fail

#### Scenario: Several requests arrive during the replacement
- **WHEN** concurrent requests arrive while the container is being replaced
- **THEN** they wait for the same replacement and only one restart happens

#### Scenario: The release build check passes after a busy deploy
- **WHEN** a release is deployed while the POS is in use and the workflow then checks the public health endpoint
- **THEN** the endpoint reports the released build within the check's retry period

### Requirement: The payment page uses compact spacing

The payment page SHALL place its card within 1 rem of the expanded header and SHALL use less top and bottom padding in that card than the standard card style, while keeping its horizontal padding, width and contents. Collapsing the header SHALL reclaim its space without obscuring the card or introducing horizontal page scrolling.

#### Scenario: A phone shows a pending payment
- **WHEN** a pending PayNow payment is opened at 390 by 700 CSS pixels with Standard text and the header collapsed
- **THEN** the amount and the whole QR code are visible without scrolling

#### Scenario: The header is expanded
- **WHEN** the payment page is opened with the header expanded
- **THEN** the gap between the header and the payment card is at most 16 CSS pixels
- **AND** the card's top and bottom padding are no more than 1 rem

#### Scenario: The viewport is narrow with large text
- **WHEN** the payment page is opened at 320 CSS pixels with Extra large text in either header state
- **THEN** nothing scrolls sideways and the actions remain reachable

### Requirement: The calculator shows its messages inside the display

When a calculation cannot be used, because it divides by zero, is too large, or gives an amount outside the checkout range, the calculator SHALL show the explanation inside its display box in the place of the total line, in an error colour, and SHALL announce it as a status to assistive technology. With no message, the display SHALL show the entry and the total as before. The display SHALL reserve the height of the longest message in the selected language and text size, so the modal does not change position or size when digits are entered, a message appears or disappears, or Clear is used. There SHALL be no empty block between the display and the keypad.

#### Scenario: A shopkeeper divides by zero
- **WHEN** the shopkeeper enters 6 ÷ 0
- **THEN** the display shows the divide-by-zero explanation where the total would be
- **AND** Apply amount stays disabled and the modal's position and size are unchanged

#### Scenario: The shopkeeper corrects the calculation
- **WHEN** the shopkeeper presses Backspace or Clear after a message
- **THEN** the message disappears, the total line returns, and the modal does not move or resize

#### Scenario: A message is announced
- **WHEN** a message appears
- **THEN** screen reader users hear it as a status without moving focus

#### Scenario: The keypad sits close to the display
- **WHEN** the calculator opens at 390 CSS pixels wide with Standard text and no message
- **THEN** the gap between the display box and the first row of keys is no more than 16 CSS pixels

#### Scenario: A long message on a narrow screen
- **WHEN** the longest message is shown at 320 CSS pixels wide with Extra large text in any supported language
- **THEN** it wraps inside the display, is not clipped, the modal does not resize and nothing scrolls sideways

### Requirement: Shopkeepers manage shop tags in Store settings

Store settings SHALL list the active shop's tags with the number of sales using each. Any member of an active shop SHALL be able to add a tag, rename a tag, and delete a tag, using the same name rules as checkout (trimmed, up to 40 characters, matched without regard to case). Renaming SHALL keep every sale linked to the tag and SHALL be refused when the new name matches another tag of the shop. Deleting SHALL require confirmation that states how many sales lose the tag, SHALL remove the tag from those sales, and SHALL leave the sales otherwise unchanged. An inactive shop SHALL show its tags but SHALL NOT allow changes. Tags SHALL be visible and changeable only to members of the shop.

#### Scenario: A shopkeeper adds a tag ahead of time
- **WHEN** a member enters a new tag name in Store settings
- **THEN** the tag appears in the list with zero sales and is offered by the checkout picker and the report filter

#### Scenario: A shopkeeper adds a tag that already exists
- **WHEN** a member adds a name that matches an existing tag ignoring case and spaces
- **THEN** the POS creates no second tag and tells the member the tag already exists

#### Scenario: A shopkeeper fixes a misspelled tag
- **WHEN** a member renames "Jewlery" to "Jewelry"
- **THEN** every sale that had the old tag shows the new name in payment views, reports and the CSV
- **AND** no sale loses its tag

#### Scenario: A rename collides with another tag
- **WHEN** a member renames a tag to a name another tag of the shop already has
- **THEN** the POS refuses with a visible error, keeps the typed name and changes nothing

#### Scenario: A shopkeeper deletes a tag
- **WHEN** a member opens delete for a tag used by three sales and confirms
- **THEN** the confirmation page first states that three sales will lose the tag
- **AND** after confirming, the tag is gone from the list, the picker, the report filter and those sales, and the sales keep their amount, status and other details

#### Scenario: A shop is inactive
- **WHEN** a member opens Store settings of an inactive shop or submits a stale tag form
- **THEN** the tags are shown without add, rename or delete controls and a stale submission changes nothing

#### Scenario: A non-member tries to manage tags
- **WHEN** an account that is not a member of the shop posts a tag change for it
- **THEN** the POS refuses and changes nothing

### Requirement: The pending PayNow payment page draws its QR as inline SVG

The page for a pending PayNow payment SHALL draw the QR as an inline vector image carrying the same payload, error correction, quiet zone and app-supplied PayNow logo as the downloadable QR image. The image SHALL have an accessible name that states the amount to pay. The page SHALL NOT embed the QR as a base64 raster image and SHALL NOT need a policy exception to display it. The QR image address for a payment SHALL keep working for members of the shop.

#### Scenario: A pending PayNow payment is shown
- **WHEN** a member opens a pending PayNow payment
- **THEN** the page contains an inline vector QR and no base64 raster image
- **AND** a QR reader decodes it to the configured PayNow destination, the fixed amount and the payment's reference

#### Scenario: The QR stays readable at small widths and large text
- **WHEN** the page is shown at 320 px wide with Extra large text
- **THEN** the QR keeps its square shape, does not overflow the page and still decodes

#### Scenario: A payment is no longer active
- **WHEN** the payment is received, voided or paid in cash
- **THEN** the page shows no QR

#### Scenario: The QR cannot be drawn
- **WHEN** drawing the QR fails
- **THEN** the page still shows the payment with edit and void available and logs a generic server message without the payload

#### Scenario: The member downloads the payment QR
- **WHEN** a member views and downloads the QR for the same pending payment
- **THEN** the inline SVG and downloaded PNG show the same centered PayNow mark and decode to the same destination, amount and reference

### Requirement: Every POS page ends with an attribution footer

Every page the POS serves, signed in or not, including error pages, SHALL end with a footer that credits Michael Cheng, Claude Code AI and ChatGPT Codex as the builders and links to the project's open-source repository. Michael Cheng SHALL link to his profile page and Open Source SHALL link to the repository, each opening in a new browsing context without access to the opener. The footer SHALL use the POS language, SHALL keep names and links the same in every language, SHALL follow the text size setting, and SHALL stay readable at 320 px without horizontal scrolling. In-place navigation SHALL NOT remove, duplicate or reload the footer.

#### Scenario: A signed-out visitor opens the POS
- **WHEN** a visitor opens the sign-in page
- **THEN** the page ends with the footer naming Michael Cheng, Claude Code AI and ChatGPT Codex, and linking Open Source to the repository

#### Scenario: A signed-in shopkeeper uses any page
- **WHEN** a shopkeeper opens checkout, a payment, reports, Store settings, the shop list, an invitation, the profile page or an error page
- **THEN** each page ends with the same footer

#### Scenario: The language is Simplified Chinese
- **WHEN** the POS language is Simplified Chinese
- **THEN** the footer wording is in Chinese while the names and links are unchanged

#### Scenario: The page is narrow with large text
- **WHEN** a page is shown at 320 px wide with Extra large text
- **THEN** the footer wraps without causing horizontal scrolling and does not overlap other content

#### Scenario: A shopkeeper navigates in place
- **WHEN** a shopkeeper opens a recent payment or starts a new sale without a full page load
- **THEN** exactly one footer remains at the end of the page and the payment content is replaced above it

#### Scenario: A link is opened
- **WHEN** a person opens either footer link
- **THEN** it opens in a new tab and the POS page stays as it was

### Requirement: The invite link can be copied with one tap

When a shopkeeper creates an invite link, the POS SHALL show it on its own page with the link text, a Copy button and a link back to Store settings, instead of placing it inside the Store settings page. The Copy button SHALL place the full link on the clipboard and confirm with a short localized message announced to assistive technology. If the browser refuses the copy, the POS SHALL select the link text and tell the shopkeeper to copy it manually. The button SHALL appear only when scripting is available, and the link text SHALL stay visible and selectable either way. The page SHALL say that the link is shown only once, works once and expires after 24 hours. The link SHALL NOT be sent to any server, logged, or stored by the copy action. The button and messages SHALL be localized in every supported language and SHALL stay usable at 320 px with Extra large text.

#### Scenario: A shopkeeper creates a link
- **WHEN** a shopkeeper uses "Create invite link" in Store settings
- **THEN** the POS shows a page with the new link, a Copy button and a link back to Store settings, without scrolling to find it

#### Scenario: A shopkeeper copies the link
- **WHEN** the shopkeeper taps Copy
- **THEN** the clipboard holds the full link and a localized "Copied" confirmation appears

#### Scenario: The browser refuses the copy
- **WHEN** the clipboard write is refused or unavailable
- **THEN** the link text is selected and a localized message asks the shopkeeper to copy it manually

#### Scenario: Scripting is unavailable
- **WHEN** the page is shown without scripting
- **THEN** no Copy button is shown and the read-only link box works as before

#### Scenario: The page is narrow with large text
- **WHEN** the link page is shown at 320 px wide with Extra large text
- **THEN** the link and buttons fit without horizontal scrolling or overlap

### Requirement: Invite links show a preview in chat apps

The invite link address SHALL answer a request that carries a well-formed token with a normal page that includes Open Graph and Twitter card tags: the PayNow POS name, a generic invitation title and description in the page language, and the existing social preview image. The preview SHALL NOT include the shop name, the token or any shop detail, and SHALL NOT use or consume the invitation. The same response SHALL store the token for the browser and continue to the invitation page without requiring a tap, and SHALL carry a visible link to continue when the browser does not follow automatically. A request without a well-formed token SHALL keep the existing behaviour.

#### Scenario: A chat app previews the link
- **WHEN** a crawler requests an invite link without cookies
- **THEN** it receives a successful page whose Open Graph title, description and image describe a PayNow POS invitation, with no shop name and no token

#### Scenario: A shopkeeper opens the link
- **WHEN** a browser opens a valid invite link
- **THEN** the token is stored and the browser continues to the invitation page, where nothing is used until the recipient accepts

#### Scenario: The preview does not use the invitation
- **WHEN** a crawler requests the link any number of times
- **THEN** the invitation stays available until a signed-in recipient accepts it or it expires

### Requirement: Every POS page carries a trademark disclaimer

Every page the POS serves, signed in or not, including error pages, SHALL show in its footer a disclaimer stating that PayNow is a registered trademark of ABS and that this is an independent open-source project, not affiliated with or endorsed by ABS or any bank. The disclaimer SHALL appear in the POS language, SHALL follow the text size setting, and SHALL stay readable at 320 px with Extra large text without horizontal scrolling or overlap. In-place navigation SHALL NOT remove or duplicate it.

#### Scenario: A visitor opens any POS page
- **WHEN** a visitor or shopkeeper opens the landing, sign-in, checkout, payment, report, Store settings, invitation, profile or an error page
- **THEN** the page footer includes the trademark disclaimer once

#### Scenario: The language is not English
- **WHEN** the POS language is Simplified Chinese, Malay or Tamil
- **THEN** the disclaimer is shown in that language, with "PayNow" and "ABS" unchanged

#### Scenario: The page is narrow with large text
- **WHEN** a page is shown at 320 px wide with Extra large text
- **THEN** the disclaimer wraps without horizontal scrolling and does not overlap other content

### Requirement: A payment can carry an optional private photo

When photo storage is configured and the shop has the `photo_upload` feature switched on, any member of a payment's shop SHALL be able to attach one photo to a pending or received payment, replace it, and remove it, from the payment page. The POS SHALL accept only JPEG, PNG and WebP files of at most 10 MB, SHALL decide the type from the file's contents, and SHALL reject anything else with a localized message and no change. Photos SHALL be stored in a private Cloudflare R2 bucket under keys the POS generates, and SHALL be served only through an authenticated POS address to members of the payment's shop, with no public storage address, `private, no-store` caching and the stored image type. A payment SHALL have at most one photo, and replacing it SHALL delete the old file. Deleting a shop's sales SHALL delete their photos whether or not the feature is switched on. When photo storage is not configured, or the shop does not have the feature switched on, the POS SHALL show no photo controls and no photo, SHALL answer the photo addresses as it does for a payment that does not exist, and SHALL behave as before. Switching a shop's feature off SHALL NOT delete its stored photos.

#### Scenario: A member attaches a photo
- **WHEN** a shop member of a shop with the feature on chooses a valid image on a payment and submits it
- **THEN** the payment page shows the photo, and other members of the shop see it too

#### Scenario: A file that is not an allowed image
- **WHEN** a member submits a file that is not JPEG, PNG or WebP, whatever its name or declared type, or larger than 10 MB
- **THEN** the POS shows a localized error and the payment keeps its current photo, if any

#### Scenario: A member replaces or removes the photo
- **WHEN** a member submits a new photo or chooses Remove photo
- **THEN** the payment shows the new photo or none, and the old file is deleted from storage

#### Scenario: A non-member asks for a photo
- **WHEN** someone who is not a member of the payment's shop, or is signed out, requests the photo address
- **THEN** the POS answers as it does for a payment that does not exist and returns no image

#### Scenario: A voided payment
- **WHEN** a payment is voided
- **THEN** its photo can no longer be changed, and can still be viewed by members

#### Scenario: A shop deletes its sales
- **WHEN** a member confirms Reset sales
- **THEN** the shop's payments and their stored photos are deleted, even when the feature is off for that shop

#### Scenario: Photo storage is not configured
- **WHEN** the R2 settings are absent
- **THEN** no photo controls or routes are offered and every other behaviour is unchanged

#### Scenario: The shop does not have the feature
- **WHEN** a shop has no `photo_upload` row, or its flag is false
- **THEN** its payment pages show no photo and no controls, uploads and photo requests are refused as for a payment that does not exist, and other shops with the feature on are unaffected

#### Scenario: A shop is switched off after using photos
- **WHEN** a shop that has photos has its flag set to false
- **THEN** the photos are no longer shown or served, are not deleted, and appear again if the flag is set back to true

### Requirement: The payment photo is shown below the tags

When a payment has a photo, the payment page SHALL show it directly below the block that holds the status, payment method, reference and tags, and SHALL NOT show it between the amount and the PayNow QR. This order SHALL hold for pending, received and voided payments, and the page SHALL stay usable at 320 px with Extra large text.

#### Scenario: A pending PayNow payment has a photo
- **WHEN** a member opens a pending PayNow payment that has a photo
- **THEN** the amount, description, QR and Mark as received button appear first, followed by the status, reference and tags, and then the photo

#### Scenario: A received or voided payment has a photo
- **WHEN** a member opens a received or voided payment that has a photo
- **THEN** the photo appears directly after the tags, before who created, received or voided the sale

#### Scenario: The page is narrow with large text
- **WHEN** the photo is shown at 320 px wide with Extra large text
- **THEN** it fits the page width without horizontal scrolling

### Requirement: Features can be switched on per shop

The POS SHALL keep a record of features that are switched on for individual shops, in a table that has at most one row per shop and feature name, with an enabled flag. A feature SHALL be active for a shop only when a row exists for that shop and that feature name with the flag set to true. A missing row or a false flag SHALL mean the feature is off. The POS SHALL read the record on each request that depends on a feature, so a change to the table takes effect without a deploy, and SHALL never write to it. There SHALL be no screen or request that changes it. A feature that depends on deployment settings SHALL also require those settings.

#### Scenario: A shop has no record
- **WHEN** a shop has no row for a feature
- **THEN** the feature is off for that shop, whatever the deployment settings are

#### Scenario: A shop is switched on
- **WHEN** a row for the shop and the feature exists with the flag true
- **THEN** the feature is active for that shop on its next request, and other shops are unaffected

#### Scenario: A shop is switched off again
- **WHEN** the flag is set to false or the row is removed
- **THEN** the feature is off for that shop on its next request

### Requirement: The interface uses one shipped typeface and one design scale

The POS SHALL serve its interface font from its own address, with long-lived caching, and SHALL allow fonts only from its own origin in the page policy. Text SHALL use only the weights 400, 500 and 600. Margins, paddings and gaps SHALL be multiples of 4 px at the standard text size, and corners SHALL come from one scale of 8, 12, 16 and 24 px. Amounts and other figures SHALL use tabular numbers. The header navigation SHALL be plain text with the current page marked, not underlined links. These changes SHALL NOT change any text, colour role, feature or section order, and pages SHALL stay usable at 320 px with Extra large text in every supported language.

#### Scenario: The font is served by the POS
- **WHEN** a browser loads any POS page
- **THEN** the page policy allows fonts only from the POS itself, the font file is served from the POS address with a one-year immutable cache, and no request goes to another host

#### Scenario: Other scripts fall back
- **WHEN** text needs characters the shipped font lacks, such as Chinese or Tamil
- **THEN** the browser uses a system font for those characters and nothing breaks

#### Scenario: The Reports table fits at desktop width
- **WHEN** a member opens Reports at a desktop width
- **THEN** every column is visible without the table being cut off, and narrower screens scroll the table horizontally

### Requirement: The landing page shows a sample payment

The public landing page SHALL show a sample payment card with an amount and a QR code in its introduction. The QR SHALL encode no payment destination, so scanning it pays nobody, and the card SHALL be described to assistive technology as a sample. The card SHALL stay within the page width at 320 px and at Extra large text.

#### Scenario: A visitor opens the landing page
- **WHEN** a visitor opens the landing page
- **THEN** a sample payment card with an amount and a QR is shown beside the sign-in button, and scanning the QR gives no payable PayNow destination
