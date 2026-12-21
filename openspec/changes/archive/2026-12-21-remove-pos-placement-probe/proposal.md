# Proposal

## Why

The POS is already serving production traffic from the Southeast Asia storefront. The temporary probe adds a deployment option, routing branch and readiness checks that operators no longer need.

## What Changes

- **BREAKING** Remove `probe-apac-se` from the accepted deployment settings and remove the query-based health probe.
- Keep `apac-se` for Southeast Asia and `current` as the default and fallback placement.
- Verify the published build through the public `/healthz` endpoint on the storefront serving production traffic.
- Remove the probe instructions from the POS deployment guide.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos` narrows production readiness to the serving storefront and removes query-based placement selection.

## Impact

Affects the POS Worker router, release configuration, Deploy POS workflow, routing tests and deployment guide.
