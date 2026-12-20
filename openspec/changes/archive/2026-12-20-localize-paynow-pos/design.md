# Design

## Context

The POS serves HTML from Express. `apps/pos/src/view.ts` supplies the shared layout and checkout views, including the fixed `en-SG` document language and date formatter. `apps/pos/src/app.ts` contains sign-in, validation, conflict, and recovery copy. The app already uses cookies for OAuth and sessions, checks the origin of POST requests, and renders the same checkout URLs before and after the language change.

## Goals / Non-Goals

**Goals**

- Make user-facing strings available in both languages through one set of Express routes and templates.
- Keep the payment flow, URL structure, and PostgreSQL schema compatible with existing sessions and transactions.

**Non-goals**

- Account-level preference sync, additional locales, and localization of the Google-hosted consent screen or Telegram apps.

## Decisions

1. **Resolve one locale per request on the server.** Use `en-SG` and `zh-Hans-SG` for HTML language metadata and display formatters. Read an allowlisted preference from a dedicated persistent cookie early enough to localize errors, and fall back to English when the cookie is missing or invalid. Browser language negotiation was considered. A stable English default and explicit choice give predictable behavior on shared shop devices.
2. **Use the existing page layout for switching languages.** Render the options as `English` and `简体中文`, with an accessible label and an indication of the current choice. Save the preference through a same-origin POST before the sign-in guard and use a redirect to render the selected language. Return to the same supported GET page when safe. Allowlist the existing POS return paths and fall back to `/` for unsupported or untrusted targets, including OAuth callback and mutation URLs. The preference cookie follows the existing HTTP-only, secure-on-HTTPS, and SameSite settings and survives sign-out. Account storage would require another preference path before sign-in and a schema migration.
3. **Keep translation and presentation at the route and view boundary.** Use typed in-repo English and Simplified Chinese message catalogs with matching keys. Include page titles, actions, form hints, statuses, alt text, error recovery, and sentences with dynamic values. Pass locale and message keys through the existing rendering path and keep dynamic content HTML-escaped. Duplicated route trees and a separate localization service were considered. A shared rendering path keeps security checks and payment behavior consistent across languages.
4. **Localize transaction dates and times only at display time.** Format timestamps with `Intl.DateTimeFormat` using the selected locale and `Asia/Singapore`. Keep the current SGD amount representation and parsing rules, stored names and descriptions, and QR generation inputs. Leave machine-facing responses such as `/healthz` and the QR endpoint independent of locale.

## Risks / Trade-offs

- The preference follows the browser. On a shared counter device the next shopkeeper inherits the selected language and can change it before signing in.
- Missing keys or overly literal translations can obscure payment actions. Enforce catalog parity and review terminology for pending, received, and voided payments. Verify translated screens and error states on a mobile viewport.

## Migration Plan

Deploy through the existing POS workflow. Existing browsers start in English and existing records are immediately available in either language. The prior server can run with the same database and ignores the new preference cookie if rolled back.
