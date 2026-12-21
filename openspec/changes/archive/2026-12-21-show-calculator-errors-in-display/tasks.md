# Tasks

## 1. Move the message into the display

- [x] 1.1 Put the total line, the live status and the hidden sizer of all messages in one grid cell inside the display box, show one at a time, and remove the separate status block and its margins. Keep the status a live region.
- [x] 1.2 Update the calculator tests that reference the old status block. Add tests that the modal's position and size do not change when digits are entered, a message appears (6 ÷ 0, an out-of-range result), Backspace or Clear is used, at 390 px Standard and 320 px Extra large in English and Simplified Chinese; that the message is announced as a status; that the gap between display and keys is at most 16 px at 390 px; and that nothing is clipped or scrolls sideways.

## 2. Verification

- [x] 2.1 Check a screenshot at 390 px and 320 px with Extra large text. Run the POS build, Biome and the PostgreSQL-backed suite.
