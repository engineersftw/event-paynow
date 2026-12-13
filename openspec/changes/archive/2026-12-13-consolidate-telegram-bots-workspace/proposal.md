# Proposal

## Why

The three PayNow Telegram bots share one Cloudflare Worker, but their source, tests, deployment configuration, and Pages companion site previously occupied the monorepo root. Giving that application its own directory and package clarifies which files and dependencies belong to the bots.

## What Changes

- Put Event PayNow Bot, Split PayNow Bot, and Simple PayNow Bot in the private `@event-paynow/telegram-bots` workspace at `apps/telegram-bots`.
- Move the Worker, Pages project, test suites, D1 migration history, and bot asset scripts together.
- Keep the root pnpm commands available and update CI, Cloudflare deployment, and developer documentation to use the new paths.
- **BREAKING** for scripts that use the former root-relative bot paths or run Wrangler or Vitest directly from the repository root. The bot workspace owns those tools.

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact

The affected surfaces are repository layout, build tooling, and deployment commands. Existing Telegram routes, Cloudflare resources, D1 migration filenames, and the explainer output path are the compatibility baseline. The POS and shared QR library retain their current workspace locations.
