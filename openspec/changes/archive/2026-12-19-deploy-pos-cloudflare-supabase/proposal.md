# Proposal

## Why

The POS deployment guide describes a manual Cloudflare Container release and a separate Supabase migration. A single GitHub Actions workflow will make the release repeatable and prevent a new POS version from being published when its database migration fails.

## What Changes

- Add a dedicated, manually triggered production POS workflow restricted to `main`.
- Version the POS Worker and Container configuration and build from the pnpm workspace root.
- Apply pending Drizzle migrations to the dedicated **POS PayNow** Supabase project before deploying the Worker. Use separate database credentials for migration and runtime.
- Check the public POS health endpoint after rollout and document the setup, release verification, and recovery procedure.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` gains an operator-facing production release workflow with a migration gate and post-deploy verification.

## Impact

The change affects a new POS GitHub Actions workflow, the POS Worker and Docker image, and deployment documentation. Operators provision the GitHub environment, Cloudflare Container account and hostname, Google OAuth client, and Supabase connection roles before the first release. Telegram deployments, local Compose, and existing PR CI keep their current entry points. The production target is the existing POS PayNow project. A staging environment is outside this change's scope.
