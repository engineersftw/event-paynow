# Spec Delta

## ADDED Requirements

### Requirement: Checkout offers a sale calculator

Signed-in checkout SHALL offer a small calculator icon button beside Amount when a new sale can be entered. The button SHALL open a modal with a decimal keypad and addition, subtraction, multiplication and division. The modal SHALL support touch and keyboard use, contain focus while open and use English or Simplified Chinese labels according to the POS language.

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
