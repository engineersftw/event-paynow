# Tasks

## 1. Profile and sign-out

- [x] 1.1 Add authenticated `GET /profile` in both shop modes using the existing account context. Test access before shop setup or selection, name and fallback escaping, isolation between accounts, no-store responses, and signed-out access.
- [x] 1.2 Replace the header account controls with a localized Profile icon link. Put the smaller Sign out button on Profile and test keyboard sign-out, the existing session and origin checks, language and text-size changes on Profile, and long names at 320 px with Extra large text. Update the POS README's account instructions.

## 2. Shop dropdown

- [x] 2.1 Provide the header with a request-scoped membership list and wire quick selection to the existing shop-selection action. Add HTTP coverage for the active marker, session persistence, empty and disabled shop states, and rejection of revoked or unrelated shops. Confirm stale checkout and settings forms still reject submission.
- [x] 2.2 Style the switch icon and localized tooltip consistently with the preference controls. Add the final All shops link and update the POS README. Use Chromium to verify keyboard and touch selection, the resulting checkout, the link to the full picker, and readable long lists in English and Simplified Chinese at Extra large text.

## 3. Integration

- [x] 3.1 Exercise the shop, Profile, language and text-size controls together at 320 px portrait and phone landscape widths. Verify a single landscape header row, unclipped dropdowns, reachable focus targets, and no sideways page scrolling. Run the POS build, Biome, and PostgreSQL-backed POS test suite.
