# PayNow POS calculator display

## ADDED Requirements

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
- **WHEN** the longest message is shown at 320 CSS pixels wide with Extra large text in English or Simplified Chinese
- **THEN** it wraps inside the display, is not clipped, the modal does not resize and nothing scrolls sideways
