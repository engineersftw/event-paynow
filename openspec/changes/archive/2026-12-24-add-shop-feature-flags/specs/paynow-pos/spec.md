## ADDED Requirements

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

## MODIFIED Requirements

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
