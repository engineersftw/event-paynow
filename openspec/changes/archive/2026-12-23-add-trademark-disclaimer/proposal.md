## Why

PayNow is a trademark of ABS, and this project is independent. Nothing in the READMEs, the POS or the Event web pages says so, so a visitor could read the project as official or bank-endorsed. The shared QR library is also named `@engineersftw/sg-payment-qr` and has not been published yet (the npm registry has no such package), so renaming it now costs nothing, while renaming it after users depend on it would not.

## What Changes

- Add a short trademark disclaimer: "PayNow is a registered trademark of ABS. This is an independent open-source project, not affiliated with or endorsed by ABS or any bank."
- Show it in the root, POS and library READMEs, in the footer of every POS page (English, Simplified Chinese, Malay and Tamil), and in the footer shared by every Event web page, which includes the public Event and Split landing pages (English, as those pages are).
- Rename the library package from `@engineersftw/sg-payment-qr` to `@engineersftw/sg-payment-qr` in the package manifests, workspace dependencies, imports, scripts, lockfile, docs and README title, and describe it as "compatible with PayNow". Rename its folder from `libs/sg-payment-qr` to `libs/sg-payment-qr` and update every path that points at it (POS Dockerfile and `.dockerignore`, deploy workflow filters, the bots' test config, scripts, docs).
- Keep as they are: the `SG.PAYNOW` identifier inside the QR payload, the repository name, the product name "PayNow POS", the bots, the domain, the QR centre logo and the `paynow-qr.png` attachment name.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos`: every POS page carries the trademark disclaimer in its footer.
- `site-footer`: every Event web page carries the trademark disclaimer in the shared footer.

## Impact

- `apps/pos/src/view.ts` and `locale.ts` (footer, four languages), `apps/telegram-bots/src/web/page.ts` (shared footer), the three READMEs.
- About fifty files change only their import specifier from `@engineersftw/sg-payment-qr` to `@engineersftw/sg-payment-qr` (source, tests, the explainer script), plus `package.json` in the library, the POS and the bots, `pnpm-lock.yaml`, `AGENTS.md` and `docs/`.
- No behaviour or database change. The folder move touches build and deploy paths, so the POS container build (`apps/pos/Dockerfile`, `.dockerignore`) and the deploy workflow's path filters for the Worker and Pages must follow it in the same change. The first deploy after the merge redeploys the Worker and Pages because the library path changes.
- The disclaimer wording is the user's to confirm: the exact legal owner name and registration status of the mark have not been checked.
