# Hinglish and Tanglish: native speaker check

Improvement 3 passes only when **two native speakers approve every translation** (one for Hinglish, one for
Tanglish, or two for each if you can). Until then the lines in `src/lib/languages.ts` are drafts.

How to check:

1. Open `src/lib/languages.ts`. Each English question has a `hinglish` and a `tanglish` line, and most have
   answer `choices` in all three languages. The openings, hint and sign-off are in `WORDS` at the bottom.
2. For each line, the speaker marks it OK, or writes a better version. Ask: would a small business owner in
   Delhi (Hinglish) or Chennai (Tanglish) read this on WhatsApp without stopping?
3. Change the lines in the file. Keep the English keys exactly as they are: the test
   `tests/unit/screen/languages.test.ts` checks that every engine question still has a line.
4. Record who approved it and when below.

| Language | Approved by | Date | Notes |
| --- | --- | --- | --- |
| Hinglish | | | |
| Tanglish | | | |

The freelancer test (4 of 5 send the questions without big changes): give 5 freelancers a sample result, let
them pick a language and copy the message, and note whether they changed it before sending. Record only what
actually happened.
