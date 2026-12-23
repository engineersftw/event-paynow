## MODIFIED Requirements

### Requirement: The QR image carries the PayNow logo in its centre

The Telegram apps SHALL supply the PayNow logo for the centre of every payment QR image they generate in chat and on the web. The logo SHALL appear over a white clear box. The logo and its clear box SHALL cover no more of the QR than error-correction level H can recover, and the QR SHALL still decode to the same payload.

#### Scenario: Logo in the centre

- **WHEN** a payment QR image is generated
- **THEN** the PayNow logo's colour appears in the centre of the QR on a white clear box

#### Scenario: Still scannable

- **WHEN** the image is decoded for payloads of short and long length
- **THEN** each decodes to its original payload

#### Scenario: A Telegram bot sends a payment QR
- **WHEN** the Event, Simple, or Split bot delivers a payment QR in chat, including delivery from the Split queue
- **THEN** the PNG shows the app-supplied PayNow mark and decodes to the original payment payload

#### Scenario: The Telegram web app displays or forwards a payment QR
- **WHEN** a payer or admin opens a payment QR on the web, or the web app forwards it to Telegram
- **THEN** the image uses the same centered PayNow mark as the bots
