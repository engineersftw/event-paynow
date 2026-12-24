## ADDED Requirements

### Requirement: A payment can carry an optional private photo

When photo storage is configured, any member of a payment's shop SHALL be able to attach one photo to a pending or received payment, replace it, and remove it, from the payment page. The POS SHALL accept only JPEG, PNG and WebP files of at most 10 MB, SHALL decide the type from the file's contents, and SHALL reject anything else with a localized message and no change. Photos SHALL be stored in a private Cloudflare R2 bucket under keys the POS generates, and SHALL be served only through an authenticated POS address to members of the payment's shop, with no public storage address, `private, no-store` caching and the stored image type. A payment SHALL have at most one photo, and replacing it SHALL delete the old file. Deleting a shop's sales SHALL delete their photos. When photo storage is not configured, the POS SHALL show no photo controls and SHALL behave as before.

#### Scenario: A member attaches a photo
- **WHEN** a shop member chooses a valid image on a payment and submits it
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
- **THEN** the shop's payments and their stored photos are deleted

#### Scenario: Photo storage is not configured
- **WHEN** the R2 settings are absent
- **THEN** no photo controls or routes are offered and every other behaviour is unchanged
