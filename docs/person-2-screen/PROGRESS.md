# Person 2 progress

- [x] Task 1: Paste screen (Sonnet)
- [x] Task 2: Send it for review (Sonnet)
- [x] Task 3: Show the review (Sonnet)
- [x] Task 4: Edit the brief and checklist (Sonnet)
- [x] Task 5: Questions (Sonnet)
- [x] Task 6: Copy (Sonnet)
- [x] Task 7: Test the whole journey, and make it work on phones (Sonnet)
- [ ] **Join**, Saturday 2 PM at the latest
- [ ] Task 8: Documents for the submission (Sonnet)
- [ ] Task 9: Final check (Opus)

## Notes

One line for each finished task.

- Task 1: paste screen with samples, vague-word warnings and the navy and gold colours. Light theme only (the dark
  `@custom-variant` line stays, so the phone's dark mode cannot leak in).
- Task 2: `requestReview` (45-second limit, never throws, server messages shown word for word, 8 tests), the working
  view, the failed state (text kept, Try again) and the banner.
- Task 3: highlights (`buildSegments`, 14 tests), summary chips, receipt, Review tab, and clicking both ways between
  the message and the points. Checked with the bakery sample at 1280 and 360 pixels.
- After Task 3: an independent review found 7 real problems (focus lost, long words widening the page on phones, tab
  height, faint focus rings). All fixed in their own commit.
- Task 4: `draft.ts` (18 tests), the Brief & checklist tab with click-to-edit lines, "added by you", add and remove.
- Task 5: Questions tab (edit, move, remove, "More questions"), focus kept after moving, and "Start again? Your edits
  will be lost." only when something was edited (the quick-mode Try again asks the same).
- Task 6: `copy-text.ts` (10 tests) and the copy bar on every tab, with a "Copying is blocked" text box as the
  fallback. The copied text was read back from the clipboard and matches SCREEN.md.
- Task 7: 8 Playwright journey tests, run at laptop and phone size (16 runs), with a fake `/api/review` each. A second
  independent review found 9 real problems (a click lost when an editor was open, focus lost after closing the
  blocked-copy box, line breaks in copied text, a 13px toast, a wrong "Nothing is confirmed" after emptying the
  checklist, tab contrast, and more). All fixed.
- Port 3000 was busy on this laptop, so the screen was tested on port 3100:
  `SITE_URL=http://localhost:3100 npx playwright test`.
