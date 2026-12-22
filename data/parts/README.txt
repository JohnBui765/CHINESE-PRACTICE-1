Families data (字族)
===================

parts.json is the data of the Families tab. For each of the 3,500 characters of level 1 of
通用规范汉字表 (data/common3500.txt), and the two characters of HSK 4-6 words outside them (嗯 粽),
it holds: a pinyin reading, the HSK level (1-6, or 0 when
the character is in no HSK 1-6 word), a short meaning, the stroke count, and the character's
direct parts: which part, which of the character's strokes it owns, where it sits, and whether
it gives the meaning, the sound or both. It also holds the side-part table (radicals.txt) and
the owner's ten family maps. tools/make-parts.mjs builds it; js/core/parts.js reads it.

radicals.txt: the owner's table of 61 common side parts (偏旁), grouped by where they sit, with
their Chinese names, the English meaning and the Kangxi number. The Vietnamese names were
written by AI (Claude, 2026-12-13) and are not yet checked by a person.

Where the data comes from
-------------------------

1. animCJK by parsimonhi, https://github.com/parsimonhi/animCJK, file dictionaryZhHans.txt,
   commit c63765b150cbd567c71d05cf4a4f8d00b57045c9 (the same commit as the stroke data in
   data/strokes/): the parts of each character and the strokes each part owns (its "acjk"
   field), and, for the characters beyond HSK 6, a reading and a meaning (from Unihan).
   Licence: GNU LGPL 3.0 or later (LICENSE-animCJK-COPYING.txt, LICENSE-LGPL-3.0.txt,
   LICENSE-GPL-3.0.txt).

2. Make Me a Hanzi by Shaunak Kishore, https://github.com/skishore/makemeahanzi, file
   dictionary.txt, commit bddc96d41bef78427ed0e034e9f7e31d71fd1b92: the etymology (which part
   gives the meaning, which the sound) and the top-level decomposition. Licence: GNU LGPL 3.0
   or later; its Unihan-derived data also under the Unicode notice
   (LICENSE-makemeahanzi-COPYING.txt, LICENSE-makemeahanzi-LGPL.txt).

3. This app's HSK files (data/hsk/): the HSK level, reading and meaning of the HSK 1-6
   characters (the level of a character = the lowest level of an HSK word that contains it).

This is MODIFIED data: changed on 2026-12-13 by tools/make-parts.mjs of this project, which
keeps only the 3,500 characters above, keeps only the direct parts of each character with
their strokes, joins the two sources, works out each part's role, drops a part that the
etymology shows is only a look-alike (米 is not the 木 family), adds the owner's checked links
and one hand fix (哥: the sound comes from 可), and writes the result as one JSON file.
Rebuilt on 2026-12-19 with the HSK 4-6 words: levels 4-6, their meanings for characters that
were beyond HSK 3, 嗯 and 粽 added, and a meaning cut short inside brackets now ends cleanly. The
modified data is freely available with the app at
https://johnbui765.github.io/CHINESE-PRACTICE-1/, as the licences ask; the
original files can be re-downloaded by the same tool (it checks their SHA-256).

The links worked out from the data are not yet checked by a person, except those of the
owner's ten maps.

2026-12-21: each record may end with a sixth field, the strokes of the character's radical
(部首), taken from the part animCJK's acjk field marks with "." (for the word page's colours:
the radical black, the rest orange). Left out when the whole character is its radical.
