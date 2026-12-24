# Tests (测验): unit tests with scaffolding

Built 2026-12-24 for Two's HSK 1 tests (Bài 1–15, three sets each: Set 1 with listening, Set 2
multiple choice and writing, Set 3 grammar).

## Where it is
Lists tab → **Tests · 测验** (above the lists, hidden while searching) → a lesson's tests → a test:
- **Exam**: like the paper test. Each recording plays twice at most; "Finish this part" locks a
  part (no going back), as the PDF says. Hints still work and cost points.
- **Practice**: Check after each question shows the mark, the right answer and the key's
  explanation. Recordings play as often as wanted.
- A sitting is saved after every change, so closing the app loses nothing; **Resume** carries on.
- **Results**: score, each part, each grammar point (Set 3), answers to mark yourself, every
  question (a tap reviews it, with "Mark it right" for a typed answer the key does not list),
  and the characters to write again → **Save to a list** adds them to the list "Missed in tests",
  so stroke order and the daily review drill them.

## Scaffolding (hints)
The Hint button gives the next hint of the question; each hint halves the points it can still
give (`HINT_FACTOR`, `hintCap`). After the last hint it becomes **Show answer**: 0 points.
- choice: the words of the recording (listening), the pinyin, then two wrong options removed
- true/false: the pinyin of the text, then its English
- write and sum: the pinyin, then the character's outline in the box
- type, gaps, fix: the pinyin of the answer, then its first character(s)
Own sentences and writing tasks have no hints; the learner marks them with the model and the
marking guide.

## Marking (js/core/tests.js, markQuestion)
- choice, true/false: right or wrong.
- write: each character is written in a box and checked stroke by stroke (Hanzi Writer, the app's
  stroke data). More than 2 slips on a character, or "I can't write it", makes it wrong. All right =
  full points; one wrong = `partial` when the question has it.
- type: the typed text is compared with every accepted answer, without punctuation and spaces
  (NFKC). One character off = `partial`.
- gaps: every gap must match. fix: half for seeing whether there is a mistake, half for the
  right sentence (the PDF's rule). sum: half for the character, half for the part that gives the
  sound.
- own, free: the learner's own mark (0 to the points, in halves up to 2 points).

## Files
- Test files are JSON: one test (`"format": "hanzi-drill-test"`) or a bundle
  (`"format": "hanzi-drill-tests", "tests": [...]`). Opened with the + on the Tests screen (several
  files at once). A test with the same id replaces the old one; its results stay.
- The format is in `prompts/tests.txt`, the AI prompt for a new test (Copy the AI prompt on the
  Tests screen). The app checks a file (`checkTest`) and lists what is wrong.
- The tests are not in the repo: they are Two's material. The converted HSK 1 tests come as one
  bundle file, made from the PDFs by a converter outside the repo, every answer checked against
  the keys.
- Stored in IndexedDB (`tests`, `testRuns`, database version 3), in the backup export.

## Not done
- Bài 11's "Extra page: words from class" (sets 1 and 2): no points, left out.
- Side forms (亻 讠 宀 …) shown in options and sums are not in the app's fonts; the phone's own
  font draws them.
- Audio is the phone's Chinese voice (speech synthesis), one turn after another with a 1.5 s
  pause. Not the recorded MP3s.
