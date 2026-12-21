# PayNow POS reset audit trail

## ADDED Requirements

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
