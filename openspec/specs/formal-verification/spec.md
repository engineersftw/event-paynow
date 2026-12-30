# formal-verification Specification

## Purpose

Give contributors reproducible evidence that selected production calculations meet their stated guarantees across the supported input domain.

## Requirements

### Requirement: Equal split proof covers supported bills

The repository SHALL provide a locally runnable proof of the production equal split calculation. For supported inputs, it SHALL verify that each share is the smallest positive whole-cent amount that covers the bill when multiplied by the headcount, that the collected total equals that product, and that the reported overage equals the collected total minus the bill.

#### Scenario: Incorrect rounding fails verification

- **WHEN** the calculation is temporarily changed to round down on a non-divisible bill and its proof is checked
- **THEN** verification fails because the collected amount can fall below the bill

### Requirement: CI reports proof failures and stale artifacts

CI SHALL run the same verification target as the local command and report failed proofs or stale generated artifacts as a failed check.

#### Scenario: Proof artifacts are behind the source

- **WHEN** a pull request changes the verified calculation and its committed generated artifacts differ from the regenerated output
- **THEN** the proof check fails and identifies the mismatch

#### Scenario: Proof and generated artifacts agree

- **WHEN** the declared proofs pass and the checked-in generated artifacts match the verified source
- **THEN** the proof check succeeds
