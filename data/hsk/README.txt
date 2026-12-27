HSK dictionary
==============

hsk1.txt ... hsk6.txt are the built-in dictionary of Hanzi Drill: the words of levels 1-6 of the
HSK syllabus that CLEC (the Center for Language Education and Cooperation) published in
November 2025, the word list of the new HSK 3.0 exam (first regular sitting on 13 December 2026).

  Level   Words here   Entries   Sentences per word   Official new words
  HSK 1      294         297            3                    300
  HSK 2      197         202            3                    200
  HSK 3      487         489            3                    500
  HSK 4      972         980            1                  1,000
  HSK 5    1,547       1,548            1                  1,600
  HSK 6    1,684       1,684            1                  1,800
  Total    5,181       5,200                                 5,400

HSK 1-3 have 988 entries (ten words with two readings a learner needs by HSK 3 have one entry
per reading: 还 hái / huán, 了 le / liǎo, 只, 地, 得, 过, 长, 着, 干, 种). HSK 4 has eight such
words (背 bēi / bèi, 待, 倒, 假, 空, 量, 数, 转) and HSK 5 one (精神 jīngshén / jīngshen).

About 200 words of the official list are missing (22 in HSK 1-3, about 197 in HSK 4-6): the
source list below has fewer words than the official counts. The official syllabus PDF could not
be read when these files were made, so the missing words are not known yet. Words the official
list repeats at a higher level with a new use (半 at HSK 1 and HSK 4) are listed once here, at
their lowest level.

Format: the lesson format of Hanzi Grid, with the sentences on "= " lines under each word:
  爱 | ài | to love; to like
  = 妈妈，我爱你！ | Māma, wǒ ài nǐ! | Mom, I love you!
The pinyin of a sentence is written as it is said, with the tone changes of prompts/examples.txt.
A line ending in " ?" would mean the AI was not sure of it; no line is flagged. The app reads
these files with js/core/hsk.js. Hanzi Grid and this app's New list can open them too, but they
keep only the first sentence of each word, and only one reading of a word written twice.

Where it comes from
- The words and their levels: complete-hsk-vocabulary by Yanis Zafirópulos,
  https://github.com/drkameleon/complete-hsk-vocabulary, file complete.min.json (main branch,
  downloaded on 2026-11-25 and again on 2026-12-19, unchanged, SHA-256
  52d8e64ba65a6db4a38ea34302c6de5df53cdb5145254b25edcbf93b80676434), MIT License
  (LICENSE-complete-hsk-vocabulary.txt). Its README does not explain its level marks t1-t7;
  their word counts match the 2025 syllabus (HSK 1-6: 294, 197, 487, 972, 1,547, 1,684 against
  300, 200, 500, 1,000, 1,600, 1,800), so they were taken as that syllabus. Only the words and
  their levels were used.
- The readings, meanings and example sentences were written for this app by Claude (an AI by
  Anthropic): HSK 1-3 on 2026-11-25 (three sentences per word, at most 12 boxes), HSK 4-6 on
  2026-12-19 (one sentence per word, 6-16 boxes in HSK 4, 6-20 in HSK 5 and 6). They follow
  prompts/examples.txt and prompts/pinyin-meaning.txt, using only characters of HSK words of the
  word's own level or lower. A script checked every line: one pinyin syllable per character, the
  tone of each syllable against the dictionary readings of its character and the prompts' tone
  changes (no two 3rd tones side by side in a sentence), the length, only the 3,500 common
  characters, no sentence twice. It cannot tell whether a sentence sounds natural or a meaning is
  right, and no person has checked the files yet, so mistakes are possible.
- No text from CC-CEDICT is in these files.

tests/unit/hsk.test.js checks the files every time the tests run.

Parts of speech (added 2026-12-27): every word line of hsk1.txt, hsk2.txt and hsk3.txt has a
part-of-speech column between the pinyin and the meaning ("爱 | ài | v. | to love"), one to three
of Hanzi Grid's 16 abbreviations joined by "/", "-" for a set phrase, and " sep." for a separable
verb (离合词). The 988 labels were written by AI (Claude) following the HSK 3.0 syllabus (2025) and
现代汉语词典, and have NOT been checked by a person. HSK 4-6 have no part-of-speech column.
