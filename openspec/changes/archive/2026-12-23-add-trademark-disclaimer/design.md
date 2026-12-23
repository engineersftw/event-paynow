## Context

The POS builds its footer in one function, `footer(copy)` in `view.ts`, appended by `page()` to every page, with its strings in `locale.ts` for four languages. The Event web app has one `FOOTER_HTML` constant in `src/web/page.ts` used by the landing page, the Split landing page, the event admin page and the payer page. The library `@engineersftw/sg-payment-qr` lives in `libs/sg-payment-qr/` (referenced by the POS Dockerfile and `.dockerignore`, `.github/workflows/deploy.yml` filters, the bots' `vitest.node.config.ts`, two tests, the explainer script and the docs) and is imported by the POS, the bots and their tests; npm has no package of that name yet.

## Decisions

- **One extra line in each existing footer.** The disclaimer is a third `<span>` after the credits and the Open Source line, using the existing footer styles (small, centred, muted, wrapping). It covers every page of each app, which is a superset of "the public landing pages", and needs no new markup per page.
- **Wording.** English text as given. POS translations: Simplified Chinese, Malay and Tamil, with "PayNow" and "ABS" unchanged. The Event web app stays English like the rest of its pages.
- **READMEs.** The same sentence goes under the title in the root, POS and library READMEs. The library README title becomes "SG Payment QR" and its description says it generates Singapore payment QR codes compatible with PayNow.
- **Package rename by search and replace.** `@engineersftw/sg-payment-qr` becomes `@engineersftw/sg-payment-qr` everywhere: three `package.json` files (name, dependency, `pnpm --filter` scripts), imports in source and tests, `render.mjs`, `docs/`, `AGENTS.md` and the README. `pnpm install` regenerates the lockfile links.
- **Folder move.** `git mv libs/sg-payment-qr libs/sg-payment-qr`, then update every path that names it: `apps/pos/Dockerfile` (two COPY lines), `.dockerignore` (two lines), the Worker and Pages filters and header comment in `deploy.yml`, `vitest.node.config.ts`, `scripts/explainer/render.mjs`, the two library-path tests, the font generator's usage comments in `scripts/generate-font.py` and `src/font-atlas.ts`, `AGENTS.md`, `docs/`, and the READMEs. `pnpm-workspace.yaml` globs `libs/*` and needs no change. The font atlas is generated code with a path in its header comment, so update the generator and the committed header together so the next regeneration produces no diff.
- **Not renamed.** The repository name, the `SG.PAYNOW` payload identifier (part of the protocol), the product name, bots, domain, QR logo, the logo source files (`paynow-logo.ts`, `paynow-qr-logo.ts`) and the `paynow-qr.png` attachment name.
- **No behaviour change.** Existing tests that import the package prove the rename; new tests cover the footer.

## Risks / Trade-offs

- The POS container build copies the library by path; a missed path breaks the POS image and the deploy. The POS build and the Docker build context are checked before merging (the POS tests alone would not catch a wrong Dockerfile path).
- A third footer line adds height to every page and to the Mini App views; kept to the existing small style.
- Names containing "PayNow" remain (product, bots, domain, logo). The disclaimer states the relationship but does not remove that exposure; a later decision after checking ABS's brand guidelines.
- If the wording about ABS's ownership turns out to be wrong, it is one string per app and the READMEs to correct.
