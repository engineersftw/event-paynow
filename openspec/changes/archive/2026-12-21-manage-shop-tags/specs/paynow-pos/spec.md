## ADDED Requirements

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
