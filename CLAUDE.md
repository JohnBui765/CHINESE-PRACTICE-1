# Hanzi Drill — practise the Chinese words and sentences you have learnt (iPhone PWA)

An offline web app (PWA) for drilling the words, characters and sentences of the owner's HSK
lessons. Its input is the **lesson list** that Hanzi Grid (repository
`CHINESE-HANDWRITING-PRACTICE-1`) saves: words with pinyin and meaning, their characters on `> `
lines, example sentences on `= ` lines. It is iPhone-first (Safari, added to the Home Screen) and
also works in Chrome or Edge on Windows. The owner is an HSK 1 beginner. It also shows whole
passages on 稿纸 in Hanzi Grid's passage format, laid out as on Hanzi Grid's PDF (see "Passages").

**The app never calls an AI, an API or another website.** After the first visit everything works
with no connection.

## How to work with me (read first)

- **Never `git commit` or `git push`.** When a milestone is done, give me a zip of the project
  folder (without `.git`, `node_modules/`, `tests/output/`) and a short assessment: what works,
  what was tested, what is left.
- **Show a plan before writing code**, and again before any large change.
- I'm learning to program. Explain decisions in plain English, briefly. No clever tricks where
  plain code works.
- Don't add dependencies beyond the lists below without asking.
- No network at runtime except loading the app's own files: no CDN, no web fonts from other
  sites, no analytics.
- Build efficiently and economically: reuse the shared shell, write only what is new.

## Tech stack (fixed)

- Plain HTML, CSS and JavaScript ES modules. No framework, no TypeScript, no bundler: the files
  in the repo are exactly the files the browser loads.
- Browsers: Safari on iPhone (iOS 17 or newer), Home Screen app; Chrome or Edge on Windows.
- **Runtime libraries** live in `vendor/` with their licence files and an exact version in
  `vendor/VERSIONS.txt`; never from a CDN. Vendor files end in `.js`.
  - **Hanzi Writer 3.7.3** (MIT): `vendor/hanzi-writer.esm.js` = the package's `dist/index.esm.js`
    unchanged (self-contained ES module). Animates strokes and quizzes writing. Always pass
    `charDataLoader` with the app's own data: the library's default loader fetches a CDN.
- **Dev-only tools:** Node 22 (`node --test`, no test library); `playwright` 1.63.0 pinned in
  `package.json` for the browser test and the icons. Nothing is shipped from `node_modules/`.

## Where the code comes from (keep it that way)

Two of the owner's apps were reused. Files copied **unchanged** stay unchanged, so a fix in one
app can be copied to the other:

- From **Vocab Studio** (`English-Practice-1`): `css/app.css` (design system), `css/screens/`
  (`today`, `lists`, `practice`, `mode-flashcard`, `mode-cloze`, `settings`), `js/ui/` (`dom`,
  `components`, `icons`, `router`, `viewport`, `clipboard`), `js/core/` (`util`, `srs`, `text`),
  `js/data/db.js`, `tools/serve.mjs`, the srs tests. Only storage names were changed (see
  "Hosting and offline"), and two lines of `components.js`: the Families and Passages tabs in `TABS`; `db.js` got the
  `passages` store (version 2). `js/data/store.js`, `js/screens/practice/{session,practice,results}.js`,
  `js/screens/practice/cloze.js` (its "In context" mode, cut down to the word bank), `today.js`,
  `lists.js`, `settings.js` are adapted copies.
- From **Hanzi Grid**: `js/core/extract.js` (the lesson and reply reader), `js/core/pinyin.js`,
  `js/core/listedit.js`, `data/common3500.txt`, `data/font-chars.txt`, `fonts/` (the two subset
  fonts, licences), `prompts/`, their tests and fixtures. Unchanged.
- From **Hanzi Grid** (its tab 3, Passage 稿纸, commit d5cf64d of 2026-12-17): `js/core/grid/`
  (`passage.js`, `extract.js`, `pinyin.js`, `layout.js`, `parts-of-speech.js`), **unchanged**, so
  a fix there can be copied here. Since then both apps' `passage.js` got the same word-list
  reader (December 2026, `fromWordList`; Hanzi Grid's `docs/passage-tab.md` §7). A saved passage is read again from its `rawText`, so a word list
  saved before this shows its pinyin now. Later the same day the owner chose a **second way**
  to show a word list instead: every line of the file (word, `= ` sentences, `> ` parts) is its
  own row, in order, repeats kept, with its own pinyin (as said: `yǒu → yóu`) and English; a word
  after 2 indent boxes, its lines after 4. Passage files and plain text are
  shown the first way, as before. Since 2026-12-23 a word list is shown here as **word cards**
  instead (see "Passages"), from the same lines; the rows remain for a word list the owner saves
  as a Passage. The count reads "24 words · 29 sentences" (`countsLabel`). They are newer than `js/core/extract.js` (which the lists use and
  which was not touched); only the Passages tab imports `js/core/grid/`. `layoutPassage` (the PDF)
  is in the copy but not used.
- Changed here since (2026-12-27, the owner's rule: this channel works on Chinese Practice only):
  `js/core/extract.js` (the part-of-speech column, capital letters), `js/core/grid/extract.js`
  (capital letters), `js/core/grid/passage.js` (keeps a word list's parts of speech, capital
  letters). A fix copied from Hanzi Grid must keep these changes.
- New here: `js/core/{lists,strokes,pinyincheck,choose,drill,hsk,gaps,match,parts,gaozhi,wordcards,speed,basics}.js`, `js/ui/basics.js`, `js/screens/basics{,-lesson,-quiz}.js`, `css/screens/basics.css`, `data/basics/`, `tests/unit/basics.test.js`, `js/data/{chars,sample,strokes,hsk,parts}.js`,
  `js/ui/{files,strokes,word,drill,glyph,family,gaozhi,wordcards,speed}.js`, `js/ui/speech.js` (Vocab Studio's, pointed at Chinese voices),
  `js/screens/{import,list-detail,families,family,passages,passage,passage-import}.js`, `js/screens/practice/{recall,write,pinyin,choose,match}.js`,
  `css/screens/{hanzi,families,passages}.css`, `tools/{update-sw,make-icons,make-strokes,make-parts}.mjs`, `icons/`,
  `data/strokes/`, `data/hsk/`, `data/parts/`, the tests in
  `tests/unit/{lists,session,strokes,pinyincheck,choose,speech,search,drill,hsk,gaps,match,parts,passages,glyph,wordcards,speed}.test.js` and
  `tests/e2e/flows.mjs`.

## Parts of speech (词性 cíxìng)

Asked for on 2026-12-27 (the owner's pick: "All seven", Chinese Practice only; the check that led
to it is in the project folder, `pos-check/`).

- **The labels:** Hanzi Grid's 16 (`js/core/grid/parts-of-speech.js`, unchanged) through
  `js/core/pos.js` (pure): `readPos(text)` → `{ value, separable, dropped }` or null (not a part
  of speech: then the column is the meaning). Up to **three** (`MOST_POS`; 在 v./prep./adv.),
  "-" = none (a set phrase, 你好), the **separable-verb mark** "v. sep." (离合词: also read from
  离合词, sep. v., separable verb, VO, động từ li hợp), and forms Hanzi Grid does not read
  (疑问代词, 方位名词, 时量词, a., ad., modal v., trợ động từ, số lượng từ …). `posText` writes
  "v./n. sep."; `posLabel` shows "能愿动词 néngyuàn dòngcí modal v." ("modal v.", not "mod.",
  which reads like "modifier"; "mod." is still read) and "· 离合 líhé"; `posSpeech` is what a tag
  says (动词，离合词); `posGroup` its colour (n, v + mod., adj, adv, pron, other).
- **In lists:** `js/core/extract.js` (Drill's copy, now changed here) reads the column between the
  pinyin and the meaning when a meaning follows it, or when it is written exactly as the app
  writes one (`国 | guó | n.`): `entry.partOfSpeech`, `entry.separable`. A line without it
  reads as before. `toLessonText` writes it back. Before this, the label went into the meaning
  ("n.; girlfriend"), so `sameMeaning` made every two nouns "mean the same": Match accepted any
  noun-noun pair and Fill the gap's bank left out every other noun. **Old lists** are read again
  once from their `rawText` (`rereadForPos` in `lists.js`, `upgradeLists()` in `store.js`, at
  start and after a backup is restored; `list.posVersion` = 1; ids kept by `withIds`).
- **Word-class store:** all lists together (`js/data/vocab.js`, `wordClassIndex(own)`: the
  passage's own labels, then the lists newest first, then the HSK dictionary), rebuilt when a
  list changes. `js/core/postags.js` (pure): `posIndex(...groups)` (sentences and "-" left
  out), `tagText(text, index)` (longest match, 8 characters at most), `rowTags(rows, tagsOf)`
  (each tag under its word's boxes in a 稿纸 row; a word cut by a row end is tagged on its first
  part).
- **Shown:** `js/ui/pos.js`: `posTag(entry, { size, short, first, abbr, button, onTap })` (the
  box: the Chinese term in KaiTi over the abbreviation; `tagEntries` maps a tag to its entry) and
  `posLine` (word page under the meaning, with the HSK entry's label when the owner's word has
  none; the back of recall cards); a tap says the term. CSS in `hanzi.css` (`--pos-*` colours,
  light and dark).
- **Passages:** a fourth grid line in each `.gz-row` (`.gz-pos`, `tagCells` in `ui/gaozhi.js`):
  one box = the term's first character (名), two = the term (名词), three or more = term and
  abbreviation; several labels: the first and "+". Word cards: a big box beside the word
  (`.wl-pos-big`, as tall as one box of the word; two or three labels smaller, `.wl-pos-many`),
  a small one in a chunk's tile, tags under the sentence strips (the file's own labels first).
  The word's box takes the file's label, else the index's (`posOf` in `postags.js`: the lists,
  then HSK), so it shows whenever its sentences are tagged (fixed 2026-12-27: it read the file
  only, and a saved word list without the column had no box). Tap a tag: `speak(posSpeech)` and
  the stroke pop-up shows **every character of the term in its own box, in one row, all written
  at the same time** (the owner's wish, 2026-12-27; `data-pos-chars` = the terms with `/`
  between them, `popupCells`: each box at most the one-character size, shrunk to fit the screen,
  at least `MIN_CELL` 44 px, 6 px between boxes, 16 px between terms; `popupPlace` takes the
  row's width and height); a tap on the pop-up writes them all again; long press (`HOLD_MS`): the word's page
  (`lineEntry` for a card's line). Chip **Parts of speech** in the corner panel (setting
  `passagePos`, default on). Honest limit: a tag says what the lists say about the word, not
  which use the sentence has. The copied `js/core/grid/passage.js` keeps the line's
  `partOfSpeech`/`separable` (word lists) and writes them back in `toPassageText`.
- **Auto-save:** adding a word list on the Passages tab also saves it as a practice list (switch
  on the import screen, setting `passageSaveList`, default on; `savePracticeList` in
  `passage-import.js`): the list remembers `fromPassage`, so saving the word list again updates
  the same list (ids kept); a list of the same name from nowhere else is updated too.
- **Prompt:** `prompts/parts-of-speech.txt`, button **Copy AI prompt: parts of speech** on New /
  Edit list (copies the prompt plus the text in the box; the reply is pasted back). Its rules:
  the HSK 3.0 syllabus (2025) then 现代汉语词典; up to three, main use first; locatives n., time
  measure words m., 想/要/会 before a verb mod., question and pointing words pron., 谢谢/再见/
  对不起 v., "-" for set phrases, A-not-A patterns, 的-phrases (热的) and number + measure word
  items (一杯); "sep." for real 离合词. Hanzi Grid is not changed (the owner's rule for this
  channel: Chinese Practice only); its reader does not know "v. sep." or three labels.
- **HSK 1-3:** each word line has the column (`爱 | ài | v. | to love`), 988 labels written by AI
  (Claude, 2026-12-27) and **not checked by a person**; `readHsk` reads it. HSK 4-6 have none.
- **Capital letters in words:** a capital Latin letter written right against a Chinese
  character keeps its box (T恤, 卡拉OK, AA制; `BOX_CHARS` in both `extract.js` copies;
  `sentenceText` in `grid/passage.js` no longer reports it dropped). `chineseChars` still drops
  it (matching, strokes: T恤 is written as 恤).
- Tests: `tests/unit/pos.test.js` (with the corrected `tests/fixtures/bai11.txt`).

## Pronunciation

- `js/ui/speech.js`: the Web Speech API with the device's **Chinese** voices (`zh`, `cmn`,
  `yue` language tags), offline on iPhone. `speak(text, { rate, voiceURI })` is synchronous and
  must be called inside a tap handler (iOS); the first tap anywhere calls `unlock()` (app.js).
  Voices are ranked Premium > Enhanced > Standard (read from the voice id, Apple reuses names),
  then by a preferred-name list (Tingting, Li-mu, Yushu, Xiaoxiao, Meijia, Sinji…), then
  mainland Mandarin > Taiwan > Cantonese. `bestVoice(voices, savedURI)` upgrades a saved basic
  voice to its downloaded copy. The app always speaks **characters**, never pinyin.
- Speakers: the front of a recall card only when the characters are the question (hearing the
  word gives away the pinyin), the back of every recall card, example sentences, the word page
  (Hear it), the pick-the-characters prompt, after a typed-pinyin answer, the results rows,
  Fill the gap after Check (the sentence, the word), each row of a sorted Match board.
  `autoSpeak` says the word when an answer is revealed (recall, pinyin, write), the whole
  sentence at Fill the gap's Check, the word of each right Match pair, and when the last write
  of "Write it" is done (always inside the tap or touch, so iOS allows it).
- Settings: Voice (sheet: Automatic, best quality, standard, a raw list of every voice with
  Copy, and how to download a voice), Speed (0.5–1.2, default 0.9), "Say the word with the
  answer", Test voice (你好！我想喝水。).

## Typed pinyin and picking characters

- `js/core/pinyincheck.js` (pure): `syllableParts` (tone marks or numbers, ü as ü/v/u:),
  `markSyllable` (the mark goes on a or e, else o in ou, else the last vowel), `applyToneToLast`
  (what the tone bar does: marks the longest valid syllable at the end of the text, keeps
  earlier marks; tone 5 removes), `toSyllables` (uses `splitPinyin` with the entry's
  characters; punctuation stripped), `gradePinyin(input, entry, { tonesRequired })` →
  `{ correct, close, message, expected }`: letters and tones right = correct; letters right but
  tones wrong or missing = close (orange); with tones not required, missing tones are fine but
  typed wrong tones still count; the dictionary pinyin and the pinyin as said are both accepted;
  儿 forms (nǎr / nar3 / nǎ ér) and a missing apostrophe (xi an) are handled.
- Mode `pinyin` (`js/screens/practice/pinyin.js`): entries with pinyin and ≤ 6 characters
  (`canTypePinyin`); a text field with `answer` attributes, Enter (the keyboard's Done) checks;
  the tone bar is placed in the practice footer above Check through `ctx.setFooterExtra(node)`
  (practice.js hides the strip once the card is answered), so it stays above the iOS keyboard;
  its keys cancel mousedown so the keyboard stays up, and the Check button gives focus back to
  the field inside the tap. While the keyboard is open (`html.kb-open` from viewport.js) the
  card is compact: smaller characters, no label, no print form; the field scrolls into view on
  focus (`keepVisible`). After Check the field turns green or red and the answer with a speaker
  appears under it.
- `js/core/choose.js` (pure): `chooseOptions(entries, entry, { count: 4, rng, pool })` → ids,
  the right one in a random place; words sharing a character first, then the same length; the
  same text never twice; sentences over 6 characters never offered. Mode `choose`
  (`choose.js`): entries with a side B; the pool is the same kind of entry (words with words,
  the "> " characters with characters); tapping a tile answers; cards remember their `options`.

## Fill the gap and Match the meanings

Designed with the owner in `docs/next-learning-methods.md` (sections 2 and 3; their answers and
what was decided where that file was unclear are at its top).

- **Where the gaps come from** (`js/core/gaps.js`, pure; no AI: the list's own sentences, its
  `= ` lines and its sentence entries, `listSentences`). `gapsOf(entries, entry)` →
  `[{ from, src, start, end, answerId }]`:
  - a **word** (depth 0): its own `= ` line when it contains the word (`exampleUnderline`); a
    word of 2+ characters also every other sentence of the list that contains it (哪儿 has three
    in Bài 7). A single character never borrows: 天 would be "found" inside 明天;
  - a **sentence** (depth 0 with punctuation): one of its chunks (`> ` lines), never a chunk that
    is the whole sentence (你好！, 不客气。); the card grades the sentence, the chunk fills the
    gap (`answerId`);
  - a **chunk** (a `> ` line under a sentence): its own `= ` line, else its place in its sentence;
  - a **character** (a `> ` line under a word): its own `= ` line, else its place inside its
    word, wherever the word is blanked (超 under 超市: ［ ］市在哪儿？ or 明天我去［ ］市。); the
    order of the `> ` lines gives the place (姐姐's first 姐 line is the first 姐);
  - `>> ` lines (parts of parts): no gap.
  `partSpans(text, parts)` finds the chunks (and a word's characters) by walking along the text
  part by part, stepping over punctuation (你好！我是王明。); a part that does not come next is
  looked for anywhere, and left out when it is not there. Positions are string indexes into the
  box text, as in `exampleUnderline`.
- **The card** (`clozeCard`): one of the entry's gaps, at random,
  `{ listId, type: 'cloze', itemId, from, src, start, end, options }`. `from` = the entry whose
  sentence is used; `src` = `'example'` (its `= ` line) or `'sentence'` (the entry itself is the
  sentence; a sentence entry can also have a `= ` line); `options` = the word bank's ids, kept
  (like Pick the characters) so a resumed or repeated card shows the same chips.
  `gapOnCard(entries, card)` → the sentence (`text`, `pinyin`, `english`) split around the gap
  (`before`, `gap`, `after`), the `answer` (the option whose characters are the gap's text) and
  the `options`, or null once the sentence is gone or the text in the gap is no longer one of
  the bank's words (Edit list); `cardResolves` uses it.
- **The word bank** (`bankFor`): up to 8 (`BANK_SIZE`) through `chooseOptions` (the confusable
  words first): the same kind as the answer (words with words; characters and chunks with
  characters and chunks), never a sentence entry, never an entry that means the same
  (`sameMeaning`, below: 奶 and 牛奶). Fewer than 2 → no card.
- **Mode `cloze`** (`js/screens/practice/cloze.js`): Vocab Studio's "In context" mode with the
  word bank only (no typed answer: the iPhone's Chinese keyboard would suggest the word). The
  label FILL THE GAP, the sentence in KaiTi with the gap, its English under it from the start
  (two words can fit one gap: 我去买＿＿。), the chips in KaiTi. A tap on a chip drops it into
  the gap; a tap on it or on the gap takes it back; Check stays disabled until the gap is filled.
  **Hint** (then "Another hint"; a double tap uses one): first the missing word's pinyin and
  meaning in an orange box, then half the wrong chips (rounded down) fade and are disabled; any
  hint makes the answer `hinted` (keeps the box). After Check: the gap green, or the choice
  struck through in red with the answer beside it; the right chip green, a wrong choice red; the
  sentence's pinyin appears under it (never before: `splitPinyin` cannot cut a sentence with 儿
  inside, so a pinyin line with a gap would sometimes be wrong); then the answer word with its
  pinyin, a speaker, the pencil (`showWord`) and its meaning; a speaker for the sentence in the
  card's head; `autoSpeak` says the whole sentence inside the Check tap. The footer's detail:
  word · pinyin · meaning.
- **Its styles:** `css/screens/mode-cloze.css` is Vocab Studio's, unchanged. The gap's width is
  set through its `--cz-w` variable to 2.4em for every answer (Vocab Studio sizes it by the
  answer), so the gap never tells how many characters are missing. The Chinese parts are in
  `hanzi.css` (`.cz-sentence.kai` 28 px, the chips in KaiTi 26 px, normal weight because KaiTi
  has no bold; the `gp-` classes).
- **Which entries can be matched** (`js/core/match.js`, pure): `canMatch` = a meaning and 1–6
  Chinese characters (short sentences such as 不客气。 too). `clash(a, b)` = the same characters,
  or a meaning in common: `sameMeaning` in `js/core/lists.js` compares meanings piece by piece
  (`meaningParts`: split at ; , / with a leading "to", "a", "an" or "the" dropped), so 想 "to
  miss, to want" and 要 "to want" clash.
- **Boards** (`makeBoards`): ⌈n/7⌉ boards, as even as possible (10 → 5 + 5, 13 → 7 + 6, 19 →
  7 + 6 + 6). The entries are shuffled, then each goes on the board with the most room where
  nothing clashes with it, else on the board with the most room anyway; `isPair` then accepts
  either match of the two. Each board is in lesson order. On Bài 3–4, everything (59 entries,
  9 boards), the four 国, 姐姐/姐/姐, 吗/呢 and 朋/友 stay apart. A card is a board:
  `{ listId, type: 'match', itemIds: [...] }`.
- **Mode `match`** (`js/screens/practice/match.js`): two columns in one grid, so the rows line
  up (cells at least 56 px): the Chinese in KaiTi on the left (lesson order, no pinyin), the
  meanings on the right, shuffled and never in the very order of the words. Tap an item in one
  column, then one in the other (another tap in the same column moves the selection; the same
  item again deselects it). Right: both turn green and stay in place, and the word is said
  (`autoSpeak`, inside the tap). Wrong: both shake red for 0.4 s and are deselected; it is a miss
  for the entry of the item tapped first. The footer button is disabled and counts down ("4
  pairs left"); the last match grades the board, as Pick the characters does: green "Every pair
  right the first time.", else orange "Missed: 明天, 东西" with "It comes back at the end." /
  "They come back at the end." and a refresh icon when a retry board follows (`practice.js` lets
  a result set its banner icon, `feedback.icon`). The board never auto-continues
  (`noAutoAdvance`). 350 ms later it is sorted: each meaning slides beside its word, the pinyin
  appears under each word, the missed rows turn orange and each row gets a speaker; a tap then
  opens the word page.
- **Grading a board** (`answer()` in `session.js`): each entry of `result.items`
  (`[{ itemId, correct }]`) is recorded on its own under `match:<itemId>`, the first time only, so
  the entries that top up a board never count twice. The missed ones come back at the end on a
  smaller board (`retryBoard`: the missed entries topped up to 4 with matched ones of the same
  board, in its order), at most `MAX_RETRIES` times. `cardResolves` is true while 2 of a board's
  entries exist; `practice.js` passes them as `ctx.items`. The header counts boards, the results
  count entries. A board is saved when it is finished: closing the app in the middle of one
  starts that board again. "Practise mistakes" deals the missed entries into boards and tops a
  board up to 4 with entries of the list that clash with none of it (`spare`); those top-ups are
  graded too (their first try in that session).
- **On the list page:** "Match the meanings · Up to 7 words at a time · 10 pairs on 2 boards" and
  "Fill the gap · Pick the missing word · 10 cards" (both counted with `buildCards`). Colours:
  `--brown` (#a2845e, defined in `hanzi.css`; no other mode uses it) for Match, `--green` for
  Fill the gap; icons `link` and `blank` (already in the unchanged `icons.js`). With nothing to
  practise, Fill the gap says how to add sentences (Hanzi Grid's example prompt,
  `prompts/examples.txt`, or Edit list); Match asks for two entries with a meaning.

## Stroke order (data and rules)

- **Source:** animCJK `graphicsZhHans.txt` (simplified Chinese, mainland-China stroke order),
  GitHub `parsimonhi/animCJK`, commit `c63765b150cbd567c71d05cf4a4f8d00b57045c9`, SHA-256
  pinned in `tools/make-strokes.mjs`. It derives from Make Me a Hanzi and the Arphic KaiTi fonts.
  **Arphic Public License**: `data/strokes/ARPHICPL.TXT` unchanged, `data/strokes/README.txt`
  says how and when the data was changed, and the data stays freely available in the public
  repo (the same duties as the KaiTi font). The two candidate sources (animCJK and
  `hanzi-writer-data` 2.0.1) differ on 10 of the 3,500 characters: 冉肠盖甥衙滚潇慧翰髓.
- **What ships:** the 3,500 common characters (`data/common3500.txt`), all covered, and the two
  characters of HSK 4–6 words outside them (嗯 粽, added 2026-12-19; `make-strokes.mjs` adds every
  HSK word character), 3,502 in all, about 9 MB: `data/strokes/<block>.json`, one file per 256 code points (`4e.json` = U+4E00–U+4EFF),
  mapping a character to `{ s: [SVG path per stroke], m: [[x, y] points per stroke] }`;
  `data/stroke-chars.txt` lists the characters with data. Coordinates: a 1024-unit box, y up,
  top at 900, bottom at −124 (`glyphTransform` in `js/core/strokes.js` draws it). Rebuild with
  `node tools/make-strokes.mjs` (the source is cached in `tools/cache/`, not in git).
- **Loading:** `js/data/strokes.js` fetches one block file at a time, once, from the service
  worker's cache; `strokeChars()` gives the Set of characters with data.
- **Word page** (`showWord(entry, { entries, progress, drill })` in `js/ui/word.js`, a sheet as
  tall as sheets get): how to write the word comes first. Every character in its own 田字格
  (`rowBoxSize`: one character 240 px, at most 4 a row, wrapping), drawn one after the other
  by the **stroke player** (see below; since 2026-12-21, no longer Hanzi Writer) as soon as the
  page opens: its radical black, the rest orange; a tap on a box draws that character again and
  shows its numbered diagram (cell i = strokes 0..i, the newest red with its number at the
  start of its median; the first character's at first). Play again (the whole word), One stroke
  (of the chosen character), the stroke speed control (see "Stroke speed"), Hear it, then **Write it** (words of 1–4 characters that
  all have data), the note that the order is the mainland standard, and what the old entry
  sheet showed: pinyin, meaning, the AI's "not sure" flag, character warnings, the example
  sentence, the characters under the word, the progress line (`statusOf`, `warningOf`). A
  character without data shows in KaiTi in a dashed box. Opened from the list page's rows, the
  Lists search, the pencil on the back of a recall card, the missed words on the results screen
  and "Learn it" in the writing mode (`drill: true` opens straight into Write it). A second tap
  does nothing while a word page is loading; once up, the sheet covers the page. A swipe that
  starts on a box scrolls the sheet (`touch-action: manipulation` there; drawing boxes keep
  `none`). Back from Write it, the word is drawn again. Under the characters: **Families** (see
  "Families"). One stroke draws the chosen character's next stroke (`glyph.stroke(i)`). The Slower
  button (0.5×) was replaced by the shared stroke speed on 2026-12-25.
- **The stroke player** (`familyGlyph(data, size, { inherited, outline, dot, number, speed })` in
  `js/ui/glyph.js`, asked for on 2026-12-21 from the owner's reference video of 青): plain SVG
  moved with `requestAnimationFrame` (no Hanzi Writer: nothing to pool, nothing added to
  `document`). The strokes in `inherited` black (`fg-old`), the others orange (`fg-new`); the
  whole character faint underneath (`outline`), a green dot at the pen's tip (`dot`; made like
  the video's on 2026-12-21: radius 56 data units, about 1/10 of the box, green #49be48 at 95%,
  a soft rim and a faint shadow from radial gradients (not a blur filter, slow to redraw on an
  iPhone XS), moved with `transform`; it fades in over `FADE` 120 ms as a stroke starts and out
  over the pause after it, like a lifted pen, where the video jumps), the
  stroke's number in green in the top-left corner (`number`). The pen eases in and out on every
  stroke (`pace(t)` = (1 − cos πt) / 2) and a stroke lasts `strokeMs(len)` = 240 + 1.8 × its
  centre line's length in data units (measured on the video: 420 units ≈ 1.0 s, 750 ≈ 1.6 s);
  the strokes do not get faster through the character. `speed` divides the time. Methods:
  `play()` (every stroke, from empty), `grow()` (the orange strokes only), `develop()` (from
  empty, the black strokes 3× as fast), `stroke(i)`, `clear()`, `setSpeed()`, `stop()` (shows
  the character whole; a stroke in progress resolves `false`, so nothing waiting on it hangs).
  The pen line is clipped to the stroke's shape, so the KaiTi shapes stay as they are.
  Used by the word page (radical colours, outline, dot, number, speed 1), the Passages pop-up
  (the same) and the Families tab (rows: dot only, 2.5 × the stroke speed; the root: dot and
  number, 1.5 ×). `speed` may be a function, read at every stroke: every screen passes
  `strokeSpeed` (js/ui/speed.js), so a change applies from the next stroke. **Radical colours** come from `radicalStrokes(ch, count)` in
  `js/data/parts.js` (parts.json's sixth field); all black when the character is its own
  radical (人, 米) or has none marked.
- **Writers are pooled** (`borrowWriter(box, char, data, { size, outline })` in
  `js/ui/strokes.js` → `{ writer, release() }`): Hanzi Writer 3.7.3 adds a `mouseup` and a
  `touchend` listener to `document` for every writer and never removes them, so a writer is
  never freed (about 30 KB, measured). A released writer is reused with `setCharacter()` (no new
  listeners), recoloured when the theme changed, its outline shown or hidden; one pool per box
  size. Each lent writer gets the shared stroke speed (`retime`: `hanziWriterTiming`, set on
  its `_options`, which Hanzi Writer reads each time it draws; a unit test checks the vendor
  file), again whenever the setting changes. Write it releases its writers at
  every step, the writing mode 450 ms after its card has slid out (it must not go blank while
  still visible). Never create a writer with `makeWriter` where `borrowWriter` can be used.
- **Write it** (`js/core/drill.js` = the order, pure; `js/ui/drill.js` = the view, in the same
  sheet, with "‹ The word" to go back): round 1 traces every character over its outline (hint
  after 1 miss; "I know it" skips the tracing), round 2 writes each character from memory
  (only the pinyin with that character's syllable marked, the meaning and "1st character of 2"
  with the meaning of its "> " line; hint after `writeHintAfter` misses; "Show the stroke" flashes
  the next stroke). A from-memory write with a wrong stroke or any help adds a **Copy** step
  (an empty box with a still model beside it, hint after 2 misses) and another from-memory try,
  at most 3 tries; then the drill moves on. Round 3 (2+ characters) writes the whole word from
  memory, at most 2 tries. All the tracing comes before the recalling, so each recall comes
  after a short gap. The end screen lists each character (first try green, after more tries
  orange, still wrong red) and the whole word, with **Again from memory** (no tracing) and
  "The word". Strictness (`writeLeniency`) applies; nothing is saved (no progress, no history).
  "I know it" and "Show the stroke" ignore taps for 400 ms after a step starts (the second tap
  of a double tap on Write it, I know it or Again from memory lands where they are). Hints draw
  the stroke at the shared stroke speed (×2, see "Stroke speed"); the control "Hints" sits under
  the step's buttons (hidden on the end screen).
- **Writing mode** (`write`): cards for entries in scope whose word has 1–4 Chinese characters
  all with data (`writableChars`; a card remembers its `chars`). One 田字格 per character; the
  quiz runs on one character at a time (`leniency`, `showHintAfterMisses` from the settings,
  backwards strokes refused). Grading: no mistakes and no outline → right; mistakes, the
  outline or a hint → correct but `hinted` (keeps the box); three automatic hints, or "Can't
  remember" (the strokes are then animated) → wrong. A card that was not perfect shows **Learn
  it**, which opens the word page straight into Write it. The stroke data of a session's cards
  is fetched once in `practice.js` and passed as `ctx.strokes`. `touch-action: none` on the box
  so drawing never scrolls.

## Stroke speed (one setting everywhere)

Asked for on 2026-12-25 (the owner's picks: one shared setting, nine levels, tests follow it with
no control, Hanzi Writer screens keep their even pen).

- **Levels** (`js/core/speed.js`, pure): `STROKE_LEVELS` 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2,
  2.5, 3 (1 = the reference video's pace, about 1 s for a middle stroke, `strokeSeconds`).
  `strokeLevel(value)` turns a saved value into the nearest level (an old Passages key such as
  'slow' too; else 1), `stepLevel(v, ±1)`, `speedLabel` ("0.75×").
- **Setting** `strokeSpeed` (default 1). `loadSettings()` carries an old `passageSpeed` over
  while no `strokeSpeed` is saved (also from a backup restored on a device without one).
- **The control** (`speedControl({ label, onChange })` in `js/ui/speed.js`): "Strokes – 0.75× +",
  one level per tap, the ends disabled; every control on the screen follows the setting. On the
  word page (in place of Slower), the Passages panel, the family page (beside Play; not with
  reduced motion), Write it ("Hints") and the writing mode ("Hints and answer"); Settings →
  Writing has a slider with nine stops. Tests use the setting with no control.
- **Hanzi Writer** (`hanziWriterTiming`): its speed 1 is about three times our 1×, so
  `strokeAnimationSpeed` = 0.32 × level, `delayBetweenStrokes` = 300 / level ms, hints
  (`strokeHighlightSpeed`) twice the answer's speed. Its pen stays even (it cannot ease).
- The family tree's pause after each row is 120 ms ÷ the level; the twig's 220 ms is not.

## HSK dictionary (data and rules)

- **What:** the words of HSK 1–6 of the 2025 syllabus (CLEC, November 2025: the word list of the
  HSK 3.0 exam, first regular sitting 13 December 2026; the 2021 standard GF0025-2021 is a
  teaching framework with other counts, not the exam list) in `data/hsk/hsk1.txt` … `hsk6.txt`:
  - HSK 1–3: 978 words (294 + 197 + 487), each with its dictionary pinyin, a short meaning and
    **three example sentences** (at most 12 boxes). A word whose two readings a learner needs by
    HSK 3 (还 hái / huán and 9 more) has one entry per reading: 988 entries, 2,964 sentences.
  - HSK 4–6 (added 2026-12-19, the owner's choice: one sentence now, more later): 4,203 words
    (972 + 1,547 + 1,684), 4,212 entries (8 two-reading words in HSK 4, 精神 in HSK 5), each with
    **one example sentence** (6–16 boxes in HSK 4, 6–20 in HSK 5–6).
  - About 200 words of the official list (300/200/500/1,000/1,600/1,800 new words) are missing
    from the source; the official syllabus PDF could not be read to find them.
  Look-up only: HSK words are not practised and have no progress.
- **Format:** the lesson format with the `= ` lines under each word and `# HSK n` on top;
  " ?" ends a line the AI was not sure of. `readHsk(text, level)` in `js/core/hsk.js` (pure)
  reads it (`readText()` keeps one sentence per word and drops a word's second reading, so the
  dictionary does not use it). `hskDictionary()` in `js/data/hsk.js` loads the six files once
  (`HSK_LEVELS`): `{ lists: [{ id: 'hsk1', name: 'HSK 1', entries }], byWord }`; an entry is
  `{ id: 'hsk1-12', word, pinyin, meaning, depth: 0, hsk: 1, unsure, examples: [{ text, pinyin, meaning, unsure }] }`
  with its first sentence also in `example`, `examplePinyin`, `exampleMeaning`.
- **Source:** the words and levels from `complete-hsk-vocabulary` (MIT; notice in
  `data/hsk/LICENSE-complete-hsk-vocabulary.txt`; its level marks t1–t6, same file and SHA-256
  for both builds); the readings, meanings and sentences written by AI (Claude; HSK 1–3 on
  2026-11-25, HSK 4–6 on 2026-12-19) following `prompts/examples.txt` and
  `prompts/pinyin-meaning.txt`; no CC-CEDICT text. `data/hsk/README.txt` says all this. Not yet
  checked by a person.
- **Rules** (`tests/unit/hsk.test.js` checks the files): every sentence has the word unchanged,
  Chinese punctuation, ends in 。？！ (its pinyin in . ? !), one pinyin syllable per character
  with tone marks (an r-ending counts as the syllable ér of its 儿, anywhere in the sentence:
  `sentenceSyllables` in the test; `splitPinyin` alone only knows a 儿 at the end), only the
  3,500 common characters (the word's own characters excepted: 嗯 粽), no sentence twice in all
  six files; every character of the words has stroke data. HSK 4–6 also: exactly one sentence,
  the lengths above, only characters of HSK words of the word's level or lower, no two 3rd tones
  side by side, no " ?" flag. 嗯 ǹg is the one syllable `splitPinyin` cannot read (no vowel), so
  its pinyin is not split (`NO_VOWEL` in the test). While the files were written, a stricter
  checker (kept out of the repo) also compared each syllable's tone with the dictionary readings
  of its character (from complete-hsk-vocabulary and animCJK) and applied the prompts' tone
  changes.
- **Screens:** the Lists search shows, after the owner's words and lists, a section **HSK 1–6**:
  the dictionary's words (`searchWords` over the six level lists) without the ones already
  found among the owner's words, each row naming its level ("HSK 5"); an owner's word that is
  also an HSK word says so in its row ("Bài 7 · HSK 1"). The word page of an HSK word shows its
  sentences ("Examples · HSK 2", or "Example · HSK 5" for one, a speaker on each) and no
  progress; the page of an owner's word adds "More examples · HSK n" ("Another example" for one)
  (`hskMatches`: the same word and reading, the same tones first, else the same letters; the
  list's own sentence is not repeated). Write it works for HSK words as for any word.
- **Size and speed:** 964 KB (HSK 1–3 291 KB, HSK 4–6 673 KB), precached. `matchEntry` keeps
  each entry's folded pinyin and meaning (`searchKeys`, a WeakMap, made again when the entry
  changes) and folds the query once per search (`queryKeys`); the Lists screen prepares the
  dictionary's keys 400 ms after loading (`prepareSearch`). Measured in Node over the 5,200
  entries: about 70 ms to prepare, then 3–15 ms per key (was 20–90 ms).

## Families (字族: how characters grow from their parts)

Asked for on 2026-12-13, from the owner's notes on radicals (a table of 61 side parts) and their
`HSK1-3_character_families` PDF (ten family maps, the blueprint), in the spirit of a kanji mind
map but in the app's own style: tap 见 and see 现 视 觉 grow from it.

- **Data** (`data/parts/parts.json`, 306 KB, precached; `node tools/make-parts.mjs` builds it;
  `data/parts/README.txt`): for each of the 3,500 common characters (and 嗯 粽)
  `[pinyin, level, gloss, strokes, [[part, strokes, role, pos], ...], radical]` (`radical` =
  the strokes of the part animCJK marks as the radical 部首, "0-1"; left out when the whole
  character is its radical or none is marked; 3,319 characters, added 2026-12-21, 321 KB). The parts are the direct
  parts of animCJK's `dictionaryZhHans.txt` (its `acjk` field, read by `parseAcjk` in
  `js/core/parts.js`; the strokes each part owns, packed as "0-2,7"; a part can be split around
  another, 可 = 丁 around 口; 升 里 重 share a stroke between two parts). The role comes from Make
  Me a Hanzi's `dictionary.txt` etymology: `m` meaning, `s` sound, `b` both, `''` not known. Both
  sources LGPL-3.0, pinned to a commit and a SHA-256 (cached in `tools/cache/`); their licence
  files are in `data/parts/` (not precached).
- **What is left out:** a part the etymology shows is only a look-alike (米 is not built on 木;
  727 links, `--dropped` lists them), and parts of one stroke. The owner's ten maps (`MAPS`,
  `CHECKED` in the tool) are always kept; one hand fix: 哥 takes its sound from 可
  (`ROLE_FIXES`). `FORMS` makes the two sources' spellings of a part match (氵 水, 亻 人, ⻊ 足,
  flesh 月 ⺼…).
- **Level** of a character = the lowest level of an HSK word that contains it (`data/hsk/`, HSK
  1–6 since 2026-12-19; 0 = beyond HSK 6). For HSK 1–3 it agreed with the official 2025
  character list on 650 of 653 (饺 店 留 differ); HSK 1–6 gives 1,928 characters (the syllabus
  counts 1,940 to read by HSK 6; not compared one by one). Pinyin and meaning: the one-character
  HSK word, else its syllable in the first HSK word with it ("now (现在)"); beyond HSK 6,
  animCJK's Unihan reading and meaning. A meaning cut inside brackets ends cleanly
  (`shortGloss`).
- **Keys:** a family is keyed by its part, except 阝: `阝L` (on the left, 左耳旁, mound) and `阝R`
  (on the right, 右耳旁, city) (`familyKey`, `keyGlyph`). `data/parts/radicals.txt` is the owner's
  table of 61 side parts by place (Left side, Right side, Top, Bottom, Frames and wraps) with the
  Chinese name, its pinyin, English, Kangxi number and a Vietnamese name (written by AI, not yet
  checked). The 27 side forms that are not characters (氵 亻 讠…) are drawn from
  `data/strokes/forms.json` (`formData` in `js/data/strokes.js`): the fonts have no side forms.
- **The tree** (`familyTree`): the root's HSK 1–6 characters (1–3 until 2026-12-19, the owner's
  choice), HSK 1 first, then fewer strokes, then pinyin; a chain goes on below its character
  (元 → 完 → 院), at most 3 steps; each character once; the common characters beyond HSK 6 built
  on the root are folded away. Big parts get long trees (氵: 85 characters); rows are drawn as
  they scroll near.
- **Blue pinyin** (the owner's rule): the parent is the sound part (`s` or `b`) AND the rhyme is
  kept (`sameRhyme`: tones and the glide i/u/ü ignored; iu = iou, ui = uei, un = uen; üe and ie
  differ from e). So 元 → 完 and 青 → 请 are blue; 白 → 怕 and 可 → 阿 are not (the PDF shows them
  blue); the grey line under a character says what is true ("Sound part 白 · bái → pà").
- **Tab Families** (`js/screens/families.js`): a search (`searchFamilies`: Chinese text → the
  character's own family, then its parts' (请 → 讠, 青); Latin → side parts by the pinyin of their
  name (sandianshui), English (water), Vietnamese (ba cham thuy) or Kangxi number (85), and
  characters by pinyin or a word of their meaning), then tiles: Your maps, the side parts by
  place (each with its English and how many HSK 1–6 characters), Characters (two or more HSK
  1–6 characters, fewest strokes first). A tile pushes `family` (`js/screens/family.js`,
  `{ key }`).
- **A family** (`familyView` in `js/ui/family.js`): the root in a 112 px 田字格 with its names (a
  side part: Chinese name, pinyin, English, Kangxi number, Vietnamese), Play, Hear it; then each
  character in a 64 px 田字格 drawn by `familyGlyph` (`js/ui/glyph.js`): the strokes inherited
  from the parent black, the new ones orange (the stroke player). Beside it: pinyin (blue or not),
  meaning, HSK badge, "In your lists", how it uses its parent. **It develops** (2026-12-21, like
  the owner's reference video, a family map drawn by hand): the rows of the tree start empty
  (`fm-pending`: an empty box, the text hidden and not tappable); the root is written, then one
  row after the other (`pump()`, a queue in tree order) the trunk (`.fm-trunk`, a line down the
  left, its height set to the middle of the newest first-level row, `reach()`) and the row's
  twig (`fm-reached`) reach it, its character is written (`develop()`: the inherited part fast
  in black, then the new part in orange, the green dot) and its text fades in. Only rows on the
  screen develop (a second IntersectionObserver); a row that left the screen before its turn is
  shown whole (`finish`). Play does it all again; leaving the page (`stop`) shows everything
  whole. A tap on a box writes it again (`develop()`); a tap
  on its text opens the word page (`entryForChar`: the owner's entry, else the HSK word, else a
  look-up entry `{ lookup: true }` with no progress). Boxes are drawn as they scroll near
  (IntersectionObserver). Reduced motion: nothing moves, nothing starts empty. The rows beyond
  HSK 6 (folded away) do not develop.
- **On the word page:** a Families block (loaded after the page is up): each character's own
  family, then its parts' (at most 8 chips; a side part by its Chinese name). A chip opens the
  family inside the sheet ("‹ The word" goes back); a character there closes the sheet and opens
  its own page.
- Only the ten maps' links are checked by a person; the rest are worked out from the data.

## Passages (稿纸: a whole text, as on Hanzi Grid's PDF)

Asked for on 2026-12-19. The owner gets a passage from an AI with Hanzi Grid's passage prompts
(write a passage at an HSK level; copy a textbook text, dialogues as one paragraph per turn:
王方：…). Easy ones they read on Hanzi Grid's PDF; others they paste here to see the whole text and
tap a character for its stroke order. The owner's picks: a fifth tab; rows like the PDF (18
boxes, 15 and 20 as choices) rather than fitting the screen; the pinyin hidden until Pinyin is on;
the sentence list with pinyin, English and a speaker under the grid. Redesigned the same day for
reading without interruptions ("smooth and fluid"): a tap pops up a large box over the page that
writes the character (a speed bar: Slow, Normal, Fast); a long press opens the word page
(meaning, Write it); **Compare** shows each KaiTi row with the print row under it, without pinyin.
v5 put the sound inside the 稿纸 and dropped the sentence list under the grid: a tap on a
punctuation box or on a row's empty boxes reads the sentence, a faint speaker in each paragraph's
indent reads the paragraph, and **Translation** shows the English under the rows.
v6 (2026-12-20, built on the HSK 4–6 build): the controls moved behind one round button in the
bottom-right corner (the owner rarely uses them, so the passage gets the whole screen); hold and
drag across characters to hear them; five stroke speeds (0.25×, 0.5×, 1×, 1.5×, 2×).
v7 (2026-12-23): **no speaker icon in Passages** (the yellow boxes and a row's empty boxes are the
sound buttons), and a **Word list** mode (below), chosen before the text is pasted or opened.

- **Word list mode** (asked for on 2026-12-23: a word list as 稿纸 rows looked untidy, deep
  indents and a mostly empty row for every character). The import screen starts with "What are
  you adding? Passage · Word list"; the choice is saved as the record's `kind` (`'passage'`,
  `'wordlist'`). A record saved before (no `kind`) that reads as a word list (`fromWordList`)
  opens as cards; one saved as Passage keeps the rows (`viewOf` in `js/core/wordcards.js`).
  Choosing Passage for a word list shows a notice with "Show it as word cards"; choosing Word
  list for other text blocks Save with "Add it as a passage". `js/core/wordcards.js` (pure):
  `cardLines` groups the reader's lines (each word, its `> ` parts, the `= ` sentences under
  the word or under a part, every line kept, repeats too); `wordCards` adds each sentence's rows
  (`stripRows`: Hanzi Grid's `passageRows` with indent 1, so the one indent box is the yellow
  sound box) with the word (or the part the sentence was written for, the strip's `label`) marked
  `focus` (`focusRange`: its first place); `lineEntry` makes the word page of a card's word or
  tile from the file (`lookup`, its first sentence, its parts). `js/ui/wordcards.js`
  (`wordCardsView`, the same API as `gaozhiGrid`, built from `boxSet` in `js/ui/gaozhi.js`): a
  card per word (`.wl-card`, its own size container): the word after a yellow box in boxes 1.7×
  (a word over 6 boxes, a sentence entry, is an ordinary strip), its parts as tiles (1.15×), each
  sentence on a strip. The focused characters are a strong grey (`--gz-focus-ink`), nothing
  else changes (the owner's choice: no underline, no fill). The pinyin and meaning of the word
  and the tiles are hidden until Pinyin or Translation is on (read natively first). Each word,
  tile and strip is a drag group (`data-g`): hold-and-drag stays inside it. A long press on a
  card's word or tile opens its page (`lineEntry`); on a sentence, the character's own page.

- **Reading and line rules:** Hanzi Grid's own (`js/core/grid/passage.js`: `readPassage`,
  `passageRows`, `alignPinyin`, `passageChecks`; spec in Hanzi Grid's `docs/passage-tab.md`).
  The same text gives the same rows as on Hanzi Grid's PDF: the title centred
  (`floor((C − n) / 2)`), each paragraph (each turn of a dialogue) with 2 indent boxes, ，。、；：？！”’》
  never starting a row (they join the last box, at most 2), “‘《 never ending one, …… —— never
  split. The answer key's textbook pinyin (no 3rd-tone change; 儿 of an r-ending gets `r`).
  Plain Chinese text works too (each line a paragraph, no pinyin).
- **`js/core/gaozhi.js`** (pure): `gaozhiRows(passage, columns)` = `passageRows` with each box's
  syllable in lower case (`''` for marks, or where the pinyin does not fit: never shifted) and its
  sentence index; `columnsOf` (15, 18, 20; else 18); `passageCounts`, `countsLabel` ("3
  paragraphs · 152 boxes"); `checksFor(passage, sets)`; `canSave` (not when unfinished, the
  prompt's example, empty, or a whole-passage error such as too long; a character missing from
  the fonts is shown red but does not block, as only the PDF needs it).
- **The grid** (`js/ui/gaozhi.js`, `css/screens/passages.css`): HTML and CSS, no canvas. The grid
  is a size container (`container-type: inline-size`): a box is `100cqw / columns`, so turning
  the phone redraws nothing. Each row is one CSS grid: the pinyin line (0.6 box, as 6 mm over
  10 mm) above the boxes. Colours of the PDF: red lines `#c0392b`, indent `#fff3c4`, punctuation
  boxes `#dce9f7`, pinyin `#1f4e8c` (dark-mode variants). Characters in KaiTi at 0.8 box, marks
  from the print font (。 lower left). A joined box: its character at 0.9 size moved 0.08 box left,
  each joined mark centred 0.2 box past the row's right edge (the second 0.4 box further).
  Pinyin text is `--k` × box (0.42, smaller for long syllables, `pinyinScale`); it stays in place
  but hidden until Show pinyin.
- **The look** (asked for with v3: "like the Families page"): the paper is a card (`--card`,
  `--radius`, `--shadow-card`); a box is `100cqw / (columns + 0.5)`, the grid indented a quarter
  box, so a mark past the last box stays on the card; the red lines softened (50 % alpha); faint
  dashed 田 lines behind each KaiTi character (CSS gradients, `--gz-guide`); softer fills; the
  pinyin in `--blue`; the tapped character orange, as a family's new strokes. **The grid stays in
  the KaiTi font**, not drawn from stroke data as on Families: at 19–25 px a font draws at once
  and sharp, while drawing a 200-character passage from its strokes would read about 56 of the 83
  stroke files (about 7 MB) and keep hundreds of SVG glyphs, which an iPhone XS would feel while
  scrolling; UKai and the stroke data come from the same Arphic KaiTi, so the shapes agree. The
  large pop-up is where the stroke drawing shows.
- **Sound and translation** (v5). `gaozhiRows` gives each row `say` (its last sentence; the
  title row -1), `paragraph` (for a row that starts with the 2 indent boxes) and `ends` (the
  sentences whose last box is in it). In the grid: every box of a sentence carries `data-s`; a
  punctuation box (not a character box with a squeezed mark: that one keeps the pop-up) and the
  empty boxes of a row carry `data-say` (a tap reads that sentence; so a row like 杯 alone, with no
  mark, is heard from its empty boxes); the yellow indent boxes carry `data-para` (no speaker icon
  since v7; they glow while the paragraph is read). The screen's `reading` reads sentences one after the other
  with `speak()` (the next starts from the last one's `onEnd`; the first inside the tap, for
  iOS; a run number drops a cancelled one's late end), at the Settings voice and speed; the
  sentence being read glows (`.gz-speaking`: an inset wash, `--gz-glow`), the paragraph's
  yellow indent boxes glow too. The same box again, or a tap anywhere that is not a sound box, stops it.
  Translation (`gz-show-tr`): a `.gz-tr` line after a row holds the English of its `ends`
  (`sentenceOf`). The glow is per sentence: Safari does not report reliably which Chinese
  character is being spoken.
- **Gestures** (`boxGestures` in `js/ui/gaozhi.js`, on the grid's host): a tap is the browser's
  own `click` (never sent after a scroll); a long press is `HOLD_MS` (450 ms) from `pointerdown`
  without moving more than 10 px (`pointermove`, `pointerup`, `pointercancel` stop it); the
  click after a long press is swallowed, and the next `pointerdown` clears that, because iOS may
  send no click. `contextmenu` is cancelled; the grid has `user-select: none`,
  `-webkit-touch-callout: none`, `touch-action: manipulation`. A character's box carries
  `data-ch` (both rows in Compare); a hold starts only on one.
- **Hold and drag** (v6): when the hold fires, the box is picked (`onPicking`, class
  `gz-picked`, an orange wash, `--gz-pick`); from then on a non-passive `touchmove` listener
  calls `preventDefault`, so the finger drags the selection, not the page (the finger has not
  moved yet, so no scroll has started). The box under the finger is found with
  `document.elementFromPoint` (a touch keeps sending its events to the box where it started);
  every character and punctuation box carries `data-i`, its place in reading order (its print
  twin the same), and the pick is every box from the first to the last place, across rows.
  On lift: if the finger reached another box, `onPick` reads the picked text (`textBetween`:
  the characters with the marks joined to them and the punctuation boxes) through the same
  `reading` as the sentences, the boxes glowing; else `onHold` opens the word page (on lift,
  not at 450 ms as before). `pointercancel` drops the pick. The click after a hold is swallowed
  with `stopImmediatePropagation`, so the grid's sound listener does not read the box where
  the finger lifted. Speech reads a fragment as written, so 不禁笑 may sound clipped. No
  auto-scroll at the screen's edge.
- **The pop-up** (`strokePopup`): a 田字格 of `popupSize` (about 4½ boxes, 120–220 px, so it stays
  in proportion to the passage; v3 used half the screen, which looked too big on a computer),
  placed inside the screen by `popupPlace`: centred over the tapped box and above it, below it
  when there is no room, never past the edges, never over the corner button (`avoid`: it moves
  up above it). It is drawn by the stroke player (`familyGlyph`, `js/ui/glyph.js`: the radical
  black, the rest orange, the outline, the green dot and number, the dashed 田 lines), in a card
  like `fm-head-box`, written with `play()` at the shared stroke speed (see "Stroke speed"; until
  2026-12-25 five Passages speeds, setting `passageSpeed`); only the tapped character's stroke data is loaded. A tap on the pop-up writes it again; a tap on another character moves
  it there (an older load that finishes late is dropped); a tap anywhere else, scrolling more
  than 24 px, Compare, a redraw and leaving the page close it and give the
  writer back. A character without data shows still, with a note. The tapped box turns accent.
- **Compare** (`gz-compare`): every row also has print boxes (`gz-print`, hidden otherwise) in
  grid line 3 (the rule is `.gz-box.gz-print`: with one class it lost to `.gz-box`'s `display:
  flex`, the hidden boxes showed in line 2 and squeezed every row, the v2 bug; a small cascade
  test in `passages.test.js` checks display and grid-row for each mode), in the device's own Chinese typeface (`.sys`: PingFang SC, Microsoft YaHei…; no
  download), 0.7 box; the KaiTi row's bottom line dashed, the pinyin line gone, 0.35 box between
  pairs. The Pinyin chip is off while Compare is on.
- **Screens:** tab `passages` (every passage, newest first; + and the empty state open
  `passage-import`); `passage-import` (modal: Paste, Open file…, the text, the name from the `#`
  line, Hanzi Grid's notices and check list; a passage reply, plain Chinese text or a word list with `= ` example sentences, Save · counts; a draft kept 24 h under
  `chinese-practice-1.passage.draft.<id|new>`); `passage` (`{ passageId }`: the grid, and the
  corner button `.ps-fab` (48 px, `--safe-bottom` + 14 px from the bottom, on the screen, not in
  the scrolling part, `CONTROLS_ICON`; class `lit` = accent while Pinyin, Compare or Translation
  is on) with its panel `.ps-panel` above it: the chips Pinyin, Compare and Translation, the stroke speed control
  (`speedControl`, the shared setting), Boxes per row (setting `passageColumns`), the gesture
  hint. A pointerdown outside the panel closes it and is swallowed (capture phase on the screen:
  `stopPropagation`, then the next click is cancelled), Escape too; opening it closes the
  pop-up. The scrolling part has 88 px more room at the bottom so the button never covers the
  last row. A long press runs `entryForChar` and `showWord`; … menu: Edit passage, Save as .txt file (`toPassageText`, which
  Hanzi Grid reads), Delete passage). A saved text with no sentences (a word list without `= `
  lines, saved before December 2026) shows a note with the button Open the text, never an empty
  page, and its .txt file is the text as pasted.
- **Not built:** Hanzi Grid's prompts here (the owner uses Hanzi Grid's), a PDF, practising a
  passage, a read-along Play for the whole passage (offered, kept for later). Not verified on the
  owner's iPhone: the layout at 19-point boxes, tap and long press with a finger, the pop-up's
  animation, PingFang in Compare, the speech and its glow, chained sentences on iOS, the word cards.

## Basics (入门 rùmén: how characters work)

Asked for on 2026-12-31 (plan and picks in the project folder, `basics-plan/`): a beginner's
course written **from scratch** for this app. The owner's rule: learn from another teacher's
page only what is general knowledge; never copy its wording, examples, order, pictures or code.

- **Content** (`data/basics/lessons.json`, written by AI, Vietnamese not checked by a person):
  7 lessons (`chars`, `strokes`, `order`, `structure`, `making`, `radicals`, `history`), each
  with sections `{ title, zh, py, vi, text[], ex[], layout?, strokes?, pairs?, stat?, radicals?,
  link? }`, `write` (characters for Write it), `quiz` ([[type, count]]), `facts`, `kinds`; plus
  `pairs` (30 simplified/traditional pairs) and `pass` (0.7). An example `{ c, hi | parts |
  radical, cap }` is written by the stroke player (`familyGlyph`): `hi` = its strokes orange,
  `parts` = the first part black, `radical` = the radical black. **Every `hi` index was checked
  by eye on a numbered drawing of the stroke data.**
- **Stroke names** (`data/basics/strokes.json`): the 5 classes of the 2020 stroke-order standard
  (1 横 2 竖 3 撇 4 点 5 折; 提 under 横, 捺 under 点, every turn or hook under 折) and 23 named
  strokes with pinyin, English, Vietnamese (ngang, sổ, phẩy, chấm, mác, hất, ngang gập…) and an
  example `{ c, i }` (the stroke's place, checked against the data).
- **Quiz** (`js/core/basics.js`, pure, `tests/unit/basics.test.js`): `makeQuiz(lesson, ctx)` makes
  every question from the data: `count` (strokes of an HSK 1 character), `next` (3 candidate
  strokes over the written ones), `nameStroke`, `simpTrad`, `build` (two parts and their places
  from `parts.json`: left/right, top/bottom, around/inside), `sound` (which orange part gives
  the sound: role s or b), `radical` (orange = `rec.radical`), `kind` (the lesson's `kinds`),
  `fact`. A question has `options` and `answer`; the tests check one right answer each.
- **Screens:** `basics` (the list; tick = passed, best score, Start on the next), `basics-lesson`
  (`{ id }`: cards, examples written one after the other when a card comes on screen, the stroke
  speed control, Write them yourself, footer Check yourself), `basics-quiz` (modal, `{ id }`, the
  practice screens' look; the end: ring, Lesson passed / Nearly there, missed characters → word
  page, Try again, Done). Ways in: a card at the top of the Families tab (hidden while
  searching) and on Today until the first lesson is passed. UI pieces in `js/ui/basics.js`
  (`staticGlyph`, `layoutIcon`, `exampleBox`, `termLine`, `say`), CSS `css/screens/basics.css`.
- **Progress:** the setting `basics` = `{ done: [ids], best: { id: { right, total } } }` (in the
  settings store, so in backups; no new IndexedDB store). Not in the Leitner review.
- **Not built (release 2):** "Which layout?" and "kind of every character" from Make Me a
  Hanzi's decomposition and etymology (a `parts.json` rebuild), stroke names for every stroke of
  HSK 1-3, ancient-script pictures. Not verified: anything in a real browser or on the iPhone
  (a jsdom run in the build session opened every lesson and finished every quiz without errors).

## Picture packs (图片: pictures from Picture for Learning)

Asked for on 2027-01-02 (assessment and picks in the project folder, `picture-packs-cp1/`). The
owner's picks: packs are lists on the Lists tab; no AI prompt for Vietnamese (a pack without it
shows Chinese and pinyin); Sticker look by default; backups leave the pictures out; all five
exercises; the picture UI must look good.

- **Format:** Picture for Learning's pack, format 1 (`PACK-FORMAT.md` in that repo): a .zip with
  `pack.json` (`format`, `id`, `title`, `made`, `look`, `items: [{ id, en, zh, pinyin, vi?, file,
  width, height, master? }]`), `images/<id>.webp` (`.png` when Safari made it) and optional
  `masters/` PNGs, which are not read. A higher `format` is refused with a message.
- **Reading:** `js/core/zip.js` (pure, no library): the zip's central directory, stored files as
  they are, deflated ones through the browser's `DecompressionStream('deflate-raw')`; no zip64,
  at most 2,000 files and 60 MB. `js/core/packs.js` (pure): `readPack` checks pack.json and says
  which items were left out (no Chinese, the same word twice, a missing picture); `packEntries`
  (word = `zh`, pinyin, meaning = `vi`, `pack`, `picture`); `keepPackFields` (Edit list keeps
  the pictures); `pictureOptions` (up to 4 pictured words, confusable first).
- **Storing:** IndexedDB version 4: `packs` (the checked pack.json, `listId`, `bytes`,
  `importedAt`) and `pictures` (`{ key: 'packId/itemId', packId, type, data: ArrayBuffer }`).
  The pack becomes a list with `fromPack`; importing the same pack again replaces the pictures and
  keeps the list and its progress (`withIds`). Deleting the list deletes its pictures. Backups
  keep the list and progress, not the pictures: the list page says to import the zip again.
  `js/data/packs.js`: `readPackFile`, `savePackFile`, the picture index (`pictureOf(entry)`: the
  entry's own picture, else any pack's picture of the same word, depth 0 only; so 熊猫 in Bài 12
  shows the panda too), object URLs made once and revoked when a pack changes.
- **English is stored, never shown:** not on the cards, the list, the import screen or the word
  page of a pack word (the HSK sentences' English is hidden there: `entry.pack`).
- **The look** (`js/ui/picture.js`, `css/screens/pictures.css`): the picture on the app's own
  card, never stretched (`object-fit: contain`). Setting `pictureLook` (Settings → Picture packs):
  `sticker` = the cut-out with a soft `drop-shadow` that follows its shape (deeper in dark mode)
  and a faint warm glow behind it; `plain` = on a flat panel, no shadow. The white edge is in the
  pixels; a pack exported with border "none" is a plain cut-out. Sizes: icon, thumb, tile, card,
  hero. A sticker comes in with a small lift (`pic-pop`; none with reduced motion).
- **Screens:** Lists tab + → "Import picture pack (.zip)" → `pack-import` (modal: choose the zip,
  preview grid with Chinese and pinyin, notes: no Vietnamese, words without stroke data, a pack
  imported before, items left out; Add). The list page shows **Picture practice** (the five
  modes) and **Pictures · n** (a grid of stickers; a tap opens the word page); the other modes
  follow as "More ways to practise". A pack's list row shows its first picture. The word page
  shows the picture above the 田字格; the back of a recall card shows it small.
- **The five exercises** (card types = mode names; only depth-0 entries with a picture):
  1. `picCards` (pic-card.js): the picture first or the characters first (half each, at random),
     the back: picture, 汉字, pinyin, Vietnamese, speaker, word page. Graded like recall.
  2. `listen` (listen.js): a big play button says the word (after a tap, for iOS); four pictures
     (`pictureOptions`); a tap answers; the right one turns green with its word.
  3. `picChoose` (pic-choose.js): the picture, four 汉字 tiles (`chooseOptions`).
  4. `picMatch` (match.js with `card.type === 'picMatch'`): the Match board with pictures in
     place of the meanings, up to 6 a board (`PIC_BOARD_MAX`); graded per entry like Match.
  5. `picWrite` (write.js): the picture is the prompt, "Show pinyin" shows the pinyin and
     Vietnamese (not counted as a hint); words of 1–4 characters with stroke data.
- **Stroke data:** 浣 and 鼬 (浣熊, 臭鼬 of the woodland pack) were added through
  `data/extra-stroke-chars.txt` (read by `tools/make-strokes.mjs`): 3,504 characters.
- Tests: `tests/unit/packs.test.js` (with `tests/fixtures/mini.pack.zip`, stored, and
  `mini-deflated.pack.zip`: 4 made-up pictures); browser: `node tests/e2e/pictures.mjs
  [pack.zip]` (light and dark, every exercise, screenshots `tests/output/pictures-*.png`). The
  owner's packs are not in the repo.

## Tests (测验: unit tests with scaffolding)

Built December 2026 for the owner's HSK 1 tests (Bài 1–15: Set 1 with listening, Set 2 multiple
choice and writing, Set 3 grammar). The full description is **`docs/tests.md`**; read it before
working on tests.

- Lists tab → **Tests · 测验** → a test → **Exam** (each recording twice at most, a finished
  part locks) or **Practice** (Check after each question, with the key's explanation).
  Results: score, parts, grammar points, own marks, review of every question ("Mark it right" for
  a typed answer), characters to write again → the list "Missed in tests".
- Hints halve the points each (`HINT_FACTOR`); Show answer gives 0.
- Listening = the phone's Chinese voice (`js/ui/speech.js`), not MP3s. Written answers: typed
  with the phone's Chinese keyboard; dictation and pinyin-to-character in stroke-checked boxes.
- Test files are JSON (`"format": "hanzi-drill-test"`, or a bundle `"hanzi-drill-tests"`), opened
  or pasted on the Tests screen. Format and AI prompt: `prompts/tests.txt`. **The tests are not in
  the repo** (the owner's material); the converted HSK 1 bundle is delivered as a file.
- Code: `js/core/tests.js` (reading, checking, marking, scores, hints; no browser APIs, tested in
  `tests/unit/tests.test.js`; `HANZI_TESTS_DIR=<folder of .json>` also checks real test files),
  `js/ui/testq.js` (one renderer per question kind), `js/screens/tests.js`, `test.js`,
  `test-run.js` (modal runner, also the review), `test-results.js`, `css/screens/tests.css`.

## Hosting and offline

- Public repo `johnbui765/CHINESE-PRACTICE-1`, GitHub Pages from the `main` branch root:
  `https://johnbui765.github.io/CHINESE-PRACTICE-1/`.
- **All my PWAs share one origin** (`johnbui765.github.io`): they share Cache Storage,
  localStorage and IndexedDB. So this app keeps everything under its own name, the repo name:
  - `manifest.webmanifest`: `"id": "/CHINESE-PRACTICE-1/"` (never `"./"` or `"/"`: `id`
    resolves against the site root, not the app folder), `"start_url": "./"`, `"scope": "./"`,
    `"display": "standalone"`, name and short name `Hanzi Drill`, icons 192, 512 and a maskable
    one; `index.html` links a 180 × 180 `apple-touch-icon`.
  - Service worker `sw.js`, registered with scope `./`. Cache names are
    `chinese-practice-1-<VERSION>`; `VERSION` (a hash of all shipped files) and the `PRECACHE`
    list are written by `node tools/update-sw.mjs`. **Run it after every change**; a unit test
    fails when it is out of date. The worker opens only its own cache by name (never
    `caches.match()`), deletes on activate only caches that start with `chinese-practice-1-`,
    serves cache first then network, and answers navigations with the cached shell. A new version
    is offered with an **Update** toast; tapping it sends `SKIP_WAITING`.
  - IndexedDB database `chinese-practice-1` (stores `lists`, `progress`, `settings`, `history`,
    `passages`; version 2; `tests`, `testRuns` version 3; `packs`, `pictures` version 4).
    localStorage keys start with `chinese-practice-1.` (`nav`, `session`, `import.draft.<id>`,
    `installHintDismissed`). Never call `localStorage.clear()` or touch other keys.
  - Ask once for persistent storage; ignore the answer.
- Precached: `index.html`, `manifest.webmanifest`, `css/`, `js/`, `icons/`, `fonts/*.ttf`,
  `data/` (`*.txt`, `strokes/`, `hsk/`, `parts/`), `prompts/*.txt`, `vendor/` (without licence and readme
  files). Not `tests/`, `tools/`, `docs/`.

## Fonts

The same two subsets as Hanzi Grid, copied unchanged (full subsets, the owner's decision):
`fonts/ukai-cn.ttf` (AR PL UKai CN, Arphic Public License) for the handwriting shape 楷体 and
`fonts/noto-sans-sc.ttf` (Noto Sans SC Regular, OFL) for the print shape 黑体. CSS `@font-face`
`'Hanzi Kai'` / `'Hanzi Print'`, classes `.kai` / `.print` (`css/screens/hanzi.css`). Characters
missing from the fonts are flagged red on the list page (`data/font-chars.txt`), characters not
among the 3,500 common ones orange (`data/common3500.txt`).

**Two handwriting fonts, as on Hanzi Grid** (December 2026, the owner's decision; setting
`kaiFont`, Settings → Handwriting font): `kaiti` (default) = Windows' own KaiTi 楷体, used from
the computer by name (`FontFace` with `local('KaiTi')`, `local('楷体')`, `local('KaiTi_GB2312')`,
family `CP KaiTi`); `ukai` = the backup UKai above. KaiTi is **never copied** into the repo or the
app (Microsoft's licence). This app only draws on screen, so it needs no Local Font Access and no
permission (Hanzi Grid reads the bytes because it embeds the font in PDFs). `js/ui/kai-font.js`
sets the CSS variable `--kai-family`, which `.kai` uses, so every handwriting text follows the
pick (Passages grid and pop-up, word page, cards, Families…); Hanzi Writer's stroke drawings are
not a font and don't change. Devices without KaiTi (iPhone, iPad, Mac, Android) use the backup,
and the Settings note says so in words; the app never switches quietly. The backup draws 7
characters in the older Taiwan form (真 as 眞, also 慎 填 嗔 瞋 稹 滇). Tests: `tests/unit/kaifont.test.js`.

## Data model

```js
// List (IndexedDB "lists")
{ id, name, rawText, entries: Entry[], createdAt, updatedAt, lastPracticedAt, posVersion, fromPassage?, fromPack? }
// Entry = a Hanzi Grid entry plus an id. From readText() in js/core/extract.js:
{ id, word, depth, pinyin, said, partOfSpeech?, separable?, meaning, page, unsure, example, examplePinyin, exampleMeaning, exampleUnsure, ... }
//   depth 0 = a word or sentence; 1 = a "> " part (a character, a sentence's chunk); 2 = a part of a part
//   said = the pinyin as said in the word when it differs ("yǒu → you": said = "you")
// Progress (store "progress", key itemId = entry id): Leitner box
{ itemId, listId, box: 0..5, due, seen, right, wrong, last }
// History: { at, listId, mode, total, correct }
// Settings (store "settings"; defaults in js/data/store.js DEFAULT_SETTINGS):
{ theme: 'system'|'light'|'dark', scope: 'words'|'chars'|'all', reviewLimit: 20, autoAdvance: 0, showPrint: true,
  writeOutline: false, writeHintAfter: 3, writeLeniency: 1, pinyinTones: true, voiceURI: '', speechRate: 0.9, autoSpeak: true, passageColumns: 18,
  strokeSpeed: 1, passagePos: true, passageSaveList: true }
// Passage (store "passages"): rawText is the pasted text, read again with readPassage each time
{ id, name, rawText, createdAt, updatedAt }
// Test (store "tests", key id): a test file's JSON (docs/tests.md) plus importedAt
// Run (store "testRuns", index testId): one sitting of a test
{ id, testId, mode: 'exam'|'practice', startedAt, updatedAt, finishedAt, at, locked: [part indexes],
  checked: [question ids], answers: { questionId: { pick, chars, text, gaps, right, sound, hints, shown, plays, self } } }
```

- `withIds(entries, oldEntries)` (`js/core/lists.js`) gives ids; on **Edit list** an entry with
  the same word at the same depth keeps its id (in order), so its progress survives.
- Backups: `{ app: 'chinese-practice-1', version: 1, lists, progress, settings, history, passages, tests, testRuns }`
  (`passages`, `tests` and `testRuns` optional: an older backup merged in keeps them);
  merge or replace (one transaction).

## Screens

Tabs **Today · Lists · Passages · Families · Settings** (Basics opens from Families and Today; the Vocab Studio shell: navigation stack with swipe back,
restored after iOS evicts the app; modals from the bottom).

- **Today:** onboarding on first run (Add your first list / Try a sample list: Bài 7), storage
  warning, install hint, a paused session to Resume, the review card (cards due + new, Start
  review), streak / mastered / words tiles, recent lists, Add a list.
- **Lists:** every list with its counts ("10 words · 9 characters"), a status badge (`n due` /
  New), and a search. A search shows the matching **words** first (`searchWords` in
  `js/core/lists.js`: characters; pinyin with or without tones, tone numbers, spaces or
  apostrophes, u: for ü and v after n or l; English, "to go" = "go"; exact, then at the start,
  then inside (3 letters or more); one result per word and reading across lists, naming the
  lists it is in; at most 30, with a note when there are more), a tap opens its word page; then
  the lists whose names or words match (accent-free), as before; then the section **HSK 1–6**
  (see "HSK dictionary"). The search shows even when there are no lists.
- **New list / Edit list** (modal, `js/screens/import.js`): Paste (clipboard) or Open file…
  (`.txt`; UTF-8, UTF-16 with BOM, GB18030), the text box, the name (taken from the `#` line or
  the file name until the owner edits it), notices from the reader (`# continue`, `# nothing to
  copy`, an echoed format example, repeats removed, a wrong `# total`), a preview of the entries,
  Save. A draft survives the app being closed (24 h).
- **List** (`list-detail.js`): New / Learning / Reviewing / Mastered for the current scope; the
  **Practise** control (Words · Characters · All, the `scope` setting); the seven modes, easiest
  first, with their card counts (Word → Pinyin & meaning, Pinyin & meaning → Word, Match the
  meanings, Pick the characters, Fill the gap, Type the pinyin, Write the characters); "Review
  what is due"; every entry as a row (KaiTi, print form, pinyin with arrow,
  meaning, example in KaiTi with pinyin and English, progress, warnings), parts indented, with a
  search box above them that keeps the entries that match (`matchEntry`, lesson order; the box
  is made once, so the keyboard stays up when the page refreshes); a tap opens the word page.
  **…** menu: Edit list, Save as .txt file (`toLessonText`, Share sheet or download), Delete
  list.
- **Practice** (modal): header (close, progress, counter), the card, footer **Show answer → Didn't
  know / Knew it → Continue**; wrong cards are re-queued at the end (at most 2 extra tries);
  the session is saved as soon as the last card is graded; the snapshot lets a session resume.
- **Results:** accuracy ring, Knew / Missed / Time, the missed entries (a tap opens the word page;
  the speaker sits beside the row's button), Practise mistakes.
- **Passages:** whole texts on 稿纸 (see "Passages").
- **Tests** (from the Lists tab): see "Tests".
- **Families:** the parts of characters and what grows from them (see "Families").
- **Settings:** what to practise, cards per review, continue after grading, show the print
  form, theme, backup export/restore, storage, help sheets.

### Practice rules

- **Scope:** `words` = entries at depth 0 (words and sentences), `chars` = depth ≥ 1, `all`.
- **Modes** (in the list page's order, easiest first): `recall` (Word → Pinyin & meaning) makes
  one card per entry in scope; `recallReverse` (Pinyin & meaning → Word) only for entries with
  pinyin or meaning; `match` (Match the meanings) boards of up to 7 entries with a meaning and
  1–6 characters; `choose` (Pick the characters) for entries with pinyin or meaning; `cloze`
  (Fill the gap) for entries that have a gap in one of the list's sentences and a word bank;
  `pinyin` (Type the pinyin) for entries with pinyin and ≤ 6 characters; `write` (Write the
  characters) only for words of 1–4 characters with stroke data. Cards are
  `{ listId, type: 'recall', itemId, dir: 'word' | 'meaning' }`, `{ type: 'write', chars }`,
  `{ type: 'pinyin' }`, `{ type: 'choose', options: [ids] }`,
  `{ type: 'cloze', itemId, from, src, start, end, options }` or `{ type: 'match', itemIds }`
  (no `itemId`: a board holds several entries; see "Fill the gap and Match the meanings").
  Every type updates the same progress record (a board: each of its entries); the worst outcome
  of an entry's cards in a session counts. The Today review uses recall cards in both directions.
- **Review (Today):** cards due now across all lists. An entry that has ever been practised comes
  back whatever the scope setting; never-practised entries count only inside the scope. Entries
  being learned come before brand-new ones; the limit is `reviewLimit`; each card gets a random
  direction (meaning only when the entry has a side B).
- **Spaced repetition** (`js/core/srs.js`, unchanged from Vocab Studio): Leitner boxes 0–5,
  intervals 0, 1, 3, 7, 14, 30 days at local midnight; right = up a box, wrong = box 1 and due
  now; a right answer on a card that is not yet due keeps its box (`practise()`).

## Files and folders

```
index.html, manifest.webmanifest, sw.js
css/app.css, css/screens/*.css           design system; hanzi.css = fonts + Chinese pieces; families.css; passages.css
js/app.js                                boot: database, settings, theme, router, service worker
js/core/   extract.js pinyin.js listedit.js (Hanzi Grid) · util.js srs.js text.js (Vocab Studio) · lists.js speed.js strokes.js pinyincheck.js choose.js drill.js hsk.js gaps.js match.js parts.js gaozhi.js pos.js postags.js (new)
js/core/grid/ passage.js extract.js pinyin.js layout.js parts-of-speech.js (Hanzi Grid's tab 3, unchanged)
js/data/   db.js store.js chars.js sample.js strokes.js hsk.js parts.js vocab.js
js/ui/     dom.js components.js icons.js router.js viewport.js clipboard.js files.js speed.js strokes.js word.js drill.js speech.js glyph.js family.js gaozhi.js testq.js pos.js
js/screens/ today.js lists.js import.js list-detail.js families.js family.js passages.js passage.js passage-import.js settings.js index.js tests.js test.js test-run.js test-results.js
js/screens/practice/ session.js practice.js recall.js write.js pinyin.js choose.js cloze.js match.js results.js
vendor/ hanzi-writer.esm.js (+ licence, VERSIONS.txt)
fonts/ data/ (common3500, font-chars, strokes/ + forms.json, stroke-chars, hsk/, parts/) prompts/ icons/
tests/unit/*.test.js (npm test) · tests/e2e/flows.mjs (npm run e2e) · tests/fixtures/
docs/next-learning-methods.md            the design of Fill the gap and Match the meanings (not shipped)
docs/tests.md                            the Tests section: modes, hints, marking, the file format (not shipped)
tools/ serve.mjs update-sw.mjs make-icons.mjs make-strokes.mjs make-parts.mjs (cache in tools/cache/, not in git)
```

Browser test (`tests/e2e/flows.mjs`): serves the app at `http://localhost:8123/CHINESE-PRACTICE-1/`
(the GitHub Pages path), Chromium at iPhone size: onboarding → sample list → a full recall
session → results → Today stats → paste Bài 7 → the word page (two boxes; 牛 has 4 diagram
cells, a tap on 奶 shows 5) → the list page's search (chao: 超市, 超) → Write it on 超市 (both
traced, 超 from memory with its first stroke drawn backwards once, so Copy comes, then 市 and the
whole word; the end screen) → pick the characters (the tile matching the pinyin shown) → type
the pinyin (one card with the tone bar, one typed with marks) → a writing card → Fill the gap
(a right answer, both hints then right, a wrong one with the struck-through word) → Match the
meanings (a wrong pair first, the orange banner, the second board, the retry board of 4, results
at 90%) → the Settings
pronunciation section and voice sheet (no voices in headless Chromium) → the Lists search
(chao: 超, 超市; the 超市 row says HSK 1 and its page has More examples · HSK 1; the HSK section has
超过 and 吵 but not 超市 or 超) → the HSK section
(shui: 水 and 睡觉; 水's page has three sentences with speakers and no progress) → the Families
tab (side forms drawn) → the 见 family (视 现 觉 观 规 览; 现 blue, its 4 strokes of 见 black) → a tap grows
觉 → 现's word page, its Families chips (王, 见), 见's family inside the sheet and back → the
search (water: 氵; 请: 讠 青) → 言字旁's family → Passages (paste a dialogue, Save, the rows of the
18-box PDF, the corner button's panel with the stroke speed (1×, + 1.25×, – 1×), a tap outside closes it and does nothing
else, Pinyin with 这儿 zhè r and the button lit, a tap pops up 商 being written, a tap on 李 moves
it, a tap elsewhere closes it, a long press opens 商's word page, hold 王 and drag to 好: five boxes
picked and no word page, Compare with 18 print boxes and no pinyin,
15 boxes per row, a tap on 。 reads without a pop-up, no speaker icon, Translation
under the rows) → a word list saved before the choice opens as cards → Word list mode (choose Word
list, paste Bài 12: 24 cards, 天气's boxes and tiles, its grey 天 气 in the sentences, pinyin and
meaning hidden until switched on, a long press on the word opens its page with "weather", a drag
stays in its sentence) → manifest id →
service worker cache prefix → other apps' caches untouched → offline reload with the KaiTi font.
Strokes are drawn with the mouse along the data's medians (`drawChar`: it reads the writer's SVG
transform, so the real Hanzi Writer quiz checks them). Screenshots in `tests/output/`.

## Milestones

1. **Shell and recall cards** — done: lists from Hanzi Grid files or paste, two recall modes,
   spaced repetition, Today, backup, offline, tests.
2. **Strokes** — done: the Strokes sheet (part of the word page since 3b) and the writing mode
   (see "Stroke order"), Hanzi Writer vendored, the data pipeline, settings for hints,
   strictness and tracing. Not built: a draw-and-grade-yourself fallback for characters without
   data (the writing mode simply skips such words; all 3,500 common characters have data).
3. **Typed pinyin, pick the characters, pronunciation** — done (see "Typed pinyin and picking
   characters" and "Pronunciation"). Not verified: how the voices sound on the owner's iPhone;
   headless Chromium has no voices, so the browser test only checks that the screens work.
3b. **Find a word and write it** — done (asked for before 4): the word search (Lists tab and list
   page), the word page with the stroke order first, and Write it (see "Stroke order"). Not
   built: a review schedule for writing (the owner's choice for now). Not verified: drawing
   with a finger on the owner's iPhone (the browser test draws with the mouse).
3c. **HSK 1–3 dictionary** — done (asked for before 4; see "HSK dictionary"). HSK 4–6 added on
   2026-12-19 (one sentence per word, the faster search, HSK 4–6 in Families, 嗯 粽). Not built:
   more sentences for HSK 4–6, the ~200 missing official words, practising HSK words. Not
   verified: the AI-written meanings and sentences by a person; the browser test after HSK 4–6
   (no Chromium in that session).
4. **Sentences** — partly done (2026-11-26): **Fill the gap** (a word bank, in the list's example
   sentences and textbook sentences) and, asked for with it, **Match the meanings** (see "Fill
   the gap and Match the meanings"). To do: put a sentence's chunks in order, dictation (hear the
   sentence, write the characters or the pinyin). Not verified on the owner's iPhone: tapping
   chips and cells with a finger, the speech.
3d. **Families (字族)** — done (2026-12-13; see "Families"): the Families tab, a family page
   with two-colour growing characters, the word page's Families block, the data pipeline. Not
   built: practising families ("Write the family", "Build the character"), a Families result in
   the Lists search. Not checked by a person: the generated links, the Vietnamese names. Not
   verified on the owner's iPhone: the animations, tapping the boxes.
3e. **Passages (稿纸)** — done (2026-12-19; see "Passages"), then redesigned the same day (tap
   pop-up, long press, Compare, speed bar); v5 (sound in the 稿纸, Translation) and v6
   (2026-12-20: corner button, hold and drag to hear, five speeds). The browser test's Passages
   step was written but not run (no Chromium in those sessions).
3g. **Word list cards** — done (2026-12-23; see "Passages", Word list mode): the Passage · Word
   list choice, one card per word, no speaker icons. Not verified: anything in a browser (no
   Chromium in that session; the browser test's new step 4m was written, not run).
3f. **Stroke player** — done (2026-12-21): the radical black and the rest orange on the word page
   and the Passages pop-up, a green pen dot, the stroke number, an outline and an eased pen (the
   owner's 青 video), the Family tree that develops row by row. Not verified: anything in a
   browser (no Chromium in that session; the browser test's new checks were written, not run).
3i. **Parts of speech** — done (2026-12-27; see "Parts of speech"): the column kept in its own
   field (old lists read again), the word-class store, Passages tags with sound and strokes,
   auto-save of word lists, the label on the word page and recall cards, the prompt, HSK 1-3
   labels, capital letters in words. Not verified: anything in a browser (no Chromium in that
   session), the HSK labels by a person.
3k. **Picture packs** — done (2027-01-02; see "Picture packs"): import from the device, Sticker /
   Plain look, five picture exercises, English hidden, 浣 鼬 stroke data. Checked in headless
   Chromium at iPhone size, light and dark. Not verified on the owner's iPhone (Safari, Files).
3j. **Basics (入门)** — release 1 done (2026-12-31; see "Basics"): 7 lessons, 9 question types,
   Vietnamese stroke names. Not verified in a browser or on the iPhone.
3h. **Stroke speed everywhere** — done (2026-12-25; see "Stroke speed"): one setting, nine
   levels, the – / + control on every stroke screen, a Settings slider, Hanzi Writer converted.
   Not verified: anything in a browser (no Chromium; the browser test's checks were written,
   not run), how the speeds feel on the owner's iPhone.
5. **Polish:** the AI prompt flow (Copy prompt / paste reply, filling in pinyin, meanings and
   example sentences like Hanzi Grid), README checklist on the owner's iPhone, a shared
   character bank across lists.

## Out of scope

- OCR, calling any AI or online API, making pinyin from characters.
- Stroke-order rows printed on paper: that belongs to Hanzi Grid (a later milestone there).
- A native iPhone or Windows app.
