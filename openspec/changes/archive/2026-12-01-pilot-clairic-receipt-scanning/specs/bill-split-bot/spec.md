# Spec Delta

## ADDED Requirements

### Requirement: An alternate receipt reader falls back to the baseline reader

When the operator selects an alternate reader for receipt photos, the system SHALL use the baseline reader on the same photo if the alternate cannot accept the image, the call fails, or the result is invalid or marked incomplete. A usable result SHALL enter the existing receipt review. If neither reader can read the photo, the bot SHALL retain the existing failed-scan recovery options.

#### Scenario: Alternate reader cannot use the photo

- **WHEN** the photo exceeds the alternate reader's supported image size, the alternate call fails, or the alternate reports incomplete line items
- **THEN** the bot tries the baseline reader for that photo
- **AND** if the baseline returns a usable receipt, the bot shows a single receipt review

#### Scenario: Neither reader can produce a usable receipt

- **WHEN** the alternate returns an invalid scan and the baseline fails to produce a usable receipt after any applicable retries
- **THEN** the bot offers Send another photo and Type the total instead
- **AND** the bot does not proceed to item assignment or claiming

#### Scenario: A printed charge is absent or zero

- **WHEN** the alternate reads a receipt with GST printed as zero and no printed service charge
- **THEN** the bot adds neither GST nor service charge
- **AND** an unexplained difference still goes through receipt reconciliation before splitting

#### Scenario: Voice assignment after an alternate scan

- **WHEN** an organiser uses a voice note to assign receipt items after an alternate reader was enabled
- **THEN** the bot reads the voice note and prepares assignment lines using the voice assignment configuration
