# Tasks

## 1. Disclaimer

- [x] 1.1 Add the disclaimer string to `locale.ts` in English, Simplified Chinese, Malay and Tamil and render it as a third line in the POS `footer()`. Add the English line to the shared `FOOTER_HTML` in `apps/telegram-bots/src/web/page.ts`.
- [x] 1.2 Add the disclaimer to the root, POS and library READMEs.

## 2. Package rename

- [x] 2.1 Rename `@engineersftw/sg-payment-qr` to `@engineersftw/sg-payment-qr` in `libs/sg-payment-qr/package.json`, the POS and bots `package.json` files (dependencies and `pnpm --filter` scripts), every import in source, tests and `scripts/explainer/render.mjs`, `docs/` and `AGENTS.md`. Run `pnpm install` to refresh the lockfile. Keep `SG.PAYNOW`, `paynow-qr.png` and the logo files.
- [x] 2.2 Move `libs/sg-payment-qr` to `libs/sg-payment-qr` with `git mv` and update every path that names it: `apps/pos/Dockerfile`, `.dockerignore`, the Worker and Pages filters and comment in `.github/workflows/deploy.yml`, `apps/telegram-bots/vitest.node.config.ts`, `scripts/explainer/render.mjs`, `test/node/sgqr-jsqr-roundtrip.test.ts`, `test/node/vendored-jsqr.test.ts`, the font generator and atlas header comments, `AGENTS.md`, `docs/` and the READMEs. Check that the POS Docker build context still finds the library.
- [x] 2.3 Retitle the library README "SG Payment QR", and describe it as generating Singapore payment QR codes compatible with PayNow.

## 3. Tests and checks

- [x] 3.1 Extend the footer tests: one disclaimer on each POS page type in all four languages and at 320 px with Extra large text, and one on the Event landing, Split landing, admin and payer pages. Search the tree to confirm no `@engineersftw/sg-payment-qr` remains outside archived changes.
- [x] 3.2 Run the type-check, Biome, the bots' Node and Workers suites, and the POS build and PostgreSQL-backed suite.
