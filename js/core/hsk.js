// The built-in HSK dictionary: the words of HSK 1-6 (2025 syllabus) in data/hsk/hsk1.txt ...
// hsk6.txt, each with its dictionary pinyin, a short meaning and example sentences (three in
// HSK 1-3, one in HSK 4-6). The files use the lesson format of Hanzi Grid, with the sentences
// on "= " lines under each word:
//   爱 | ài | to love
//   = 我爱妈妈。 | Wǒ ài māma. | I love my mom.
// A line that ends in " ?" was flagged by the AI that wrote it ("not sure").
// readText() in extract.js keeps one sentence per word, so the dictionary has its own reader.
// Pure: no browser APIs (Node tests import this).
import { chineseChars } from './extract.js';
import { pinyinLetters } from './lists.js';
import { readPos } from './pos.js';

// "text ?" -> ["text", true]
function unsureMark(line) {
  const unsure = /\s\?\s*$/.test(line);
  return [unsure ? line.replace(/\s\?\s*$/, '').trim() : line.trim(), unsure];
}

const columns = (text) => text.split('|').map((c) => c.trim());

// Reads one level's file. Returns its entries in file order:
// { id, word, pinyin, meaning, depth: 0, hsk: level, unsure, examples: [{ text, pinyin, meaning, unsure }] }.
// The first sentence is also put in the fields every entry has (example, examplePinyin, ...), so
// a screen that shows one example sentence shows it too.
export function readHsk(text, level) {
  const entries = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('=')) {
      const last = entries[entries.length - 1];
      const [body, unsure] = unsureMark(line.replace(/^=\s*/, ''));
      const [zh = '', pinyin = '', meaning = ''] = columns(body);
      if (last && zh) last.examples.push({ text: zh, pinyin, meaning, unsure });
      continue;
    }
    const [body, unsure] = unsureMark(line);
    const cols = columns(body);
    const [word = '', pinyin = ''] = cols;
    if (!chineseChars(word)) continue;
    // HSK 1-3 have a part-of-speech column between the pinyin and the meaning (2026-12-27,
    // written by AI, not checked by a person): "爱 | ài | v. | to love".
    let rest = cols.slice(2);
    const pos = rest.length >= 2 ? readPos(rest[0]) : null;
    if (pos) rest = rest.slice(1);
    const entry = { id: `hsk${level}-${entries.length + 1}`, word, pinyin, meaning: rest.join('; '), depth: 0, hsk: level, unsure, examples: [] };
    if (pos && pos.value) Object.assign(entry, { partOfSpeech: pos.value }, pos.separable ? { separable: true } : {});
    entries.push(entry);
  }
  for (const entry of entries) {
    const first = entry.examples[0];
    if (first) Object.assign(entry, { example: first.text, examplePinyin: first.pinyin, exampleMeaning: first.meaning, exampleUnsure: first.unsure });
  }
  return entries;
}

// Pinyin with its tones, but without spaces, apostrophes or capitals: "Dōng xi" -> "dōngxi".
const toned = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[\s'’-]/g, '');

// The HSK entries of a word from the owner's lists (byWord: word -> HSK entries). When the word
// has pinyin, only the same reading: the same tones first, else the same letters, so 还 hái
// finds 还 hái but not 还 huán.
export function hskMatches(entry, byWord) {
  const found = byWord.get(chineseChars(entry?.word || '')) || [];
  if (!pinyinLetters(entry?.pinyin)) return found;
  const same = found.filter((h) => toned(h.pinyin) === toned(entry.pinyin));
  return same.length ? same : found.filter((h) => pinyinLetters(h.pinyin) === pinyinLetters(entry.pinyin));
}
