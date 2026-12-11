# Person 1 progress

- [x] Task 1: Text tools and instant scan (Sonnet)
- [x] Task 2: Quote check and clause check (Opus)
- [x] Task 3: Check every point the AI proposes (Opus)
- [x] Task 4: Find what is missing, and build the results (Sonnet)
- [x] Task 5: Put the review together, with the quick check (Sonnet)
- [x] Task 6: The AI call (Sonnet)
- [x] Task 7: Connect the engine to the app (Sonnet)
- [ ] Task 8: Measure how good it is (Sonnet)
- [ ] **Join**, Saturday 2 PM at the latest
- [ ] Task 9: Final check (Opus)

## Notes

One line for each finished task.

- Task 1: sentence splitting, contact hiding, vague words and `quickScan`, in `src/engine/`.
- Task 2: `findQuote` and `clauseSignal`. Added a few hedge rules to RULES §5 so late hedges are caught.
- Task 3: `checkPoints` in `check.ts` and the AI reply schema in `ai-point.ts`.
- Review of Tasks 1 to 3: 20 problems fixed, mostly things wrongly shown as Confirmed.
- Task 4: `buildResult` in `outputs.ts`, tables in `decisions.ts`. Both expected results match exactly.
- Task 5: `review` in `review.ts`, with the quick check in `quick-review.ts`.
- Task 6: AI code and `npm run review` written, and tried with a real key.
- Task 7: the app uses the engine (`server.ts`, `rate-limit.ts`, both plug lines).
- Task 8, half done: `testset/cases.json` and `npm run score` written. **STOP:** a teammate checks the
  labels (`npm run score -- --list`), then run the score and write `docs/TESTING.md`.
