# Design

## Context

The POS derives its supported locales from languageNames in apps/pos/src/locale.ts. The language form saves pos_locale and returns to the current page. The view layer separately lists timestamp formatters and selects between two Open Graph locales. Client-side updates and server-rendered pages must agree.

## Goals / Non-Goals

**Goals**

Keep one selection path for all four languages and catch missing translations or metadata during development.

**Non-Goals**

Leave browser language detection, account preferences, Google-hosted pages, branded image artwork and machine-readable exports unchanged. No runtime translation service is needed.

## Decisions

- Extend the typed catalogs with ms-SG and ta-SG. Use Bahasa Melayu and தமிழ் in the menu and MS and TA on the closed control. Preserve the cookie allowlist and English fallback. A separate selector or account setting would duplicate existing behavior.
- Translate complete messages including functions with dynamic amounts, names and dates. Keep values separate from translated text to preserve word order and user data. Use the same messages for initial markup, validation and in-place updates. Automatic translation would add latency and expose transaction context.
- Use exhaustive locale mappings in view.ts for Open Graph codes and Singapore time formatters. An explicit mapping accommodates zh-Hans-SG mapping to zh_SG and avoids a silent English preview for new languages.
- Preserve menu access and allow wrapping where labels grow. Verify Tamil glyphs and spacing in a browser before adjusting CSS. Shrinking the selected text size would undermine accessibility.

## Risks / Trade-offs

- Complete catalogs can still contain misleading translations → Review payment wording in context, especially cash receipt, bank verification, voiding and resetting sales.
- Longer text can hide controls → Exercise 320 px, enlarged text and landscape layouts, including the longest calculator error and floating header control.

## Migration Plan

Deploy through the existing POS workflow. No schema or cookie migration is required. On rollback the earlier release treats either new cookie value as unsupported and displays English.
