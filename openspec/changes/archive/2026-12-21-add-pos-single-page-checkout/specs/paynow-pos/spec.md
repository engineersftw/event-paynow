# Spec Delta

## ADDED Requirements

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
