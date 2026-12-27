// postags.js: which words of a text have a part of speech, for the tags of the Passages tab
// (asked for on 2026-12-27). No AI: a word gets the labels that the owner's lists (or the
// passage's own word list, or the HSK dictionary) give it, found by the longest match. So the tag
// says what the word is in the list, not which use this sentence has (在 in 你在做什么 shows
// 动词/介词 if the list says so). No browser APIs, so Node tests import it.
import { chineseChars, isSentence } from './extract.js';

// The longest word looked for (characters).
export const MOST_CHARS = 8;
const WORD_CHAR = /[A-Z\u3007\u3400-\u4DBF\u4E00-\u9FFF]/;

const keyOf = (word) => [...String(word ?? '')].filter((ch) => WORD_CHAR.test(ch)).join('');

// An index of word -> { word, partOfSpeech, separable, pinyin, meaning, entry }, from groups of
// entries in order of trust: the first group that labels a word wins (the passage's own lines,
// then the owner's lists, then the HSK dictionary). Sentences and words without a part of
// speech (or with "-": a set phrase) are left out.
export function posIndex(...groups) {
  const index = new Map();
  for (const entries of groups) {
    for (const entry of entries || []) {
      const value = entry?.partOfSpeech;
      if (!value || value === '-' || isSentence(entry.word)) continue;
      const key = keyOf(entry.word);
      if (!key || index.has(key) || !chineseChars(entry.word)) continue;
      index.set(key, { word: key, partOfSpeech: value, separable: !!entry.separable, pinyin: entry.pinyin || '', meaning: entry.meaning || '', entry });
    }
  }
  return index;
}

// The label of one word (a card's word in Passages), or null: the same key as the tags under
// the sentences, so the word gets what its sentences show (Hanzi Drill, 2026-12-27).
export function posOf(word, index) {
  const key = keyOf(word);
  return (index && key && index.get(key)) || null;
}

// The labelled words of `text`, left to right, longest match first:
// [{ start, end, word, partOfSpeech, separable, entry }] (places are code points of the text).
export function tagText(text, index) {
  const boxes = [...String(text ?? '')];
  const out = [];
  if (!index || !index.size) return out;
  let i = 0;
  while (i < boxes.length) {
    if (!WORD_CHAR.test(boxes[i])) {
      i++;
      continue;
    }
    let run = 0;
    while (i + run < boxes.length && run < MOST_CHARS && WORD_CHAR.test(boxes[i + run])) run++;
    let found = null;
    for (let n = run; n >= 1; n--) {
      const hit = index.get(boxes.slice(i, i + n).join(''));
      if (hit) {
        found = { start: i, end: i + n, ...hit };
        break;
      }
    }
    if (found) {
      out.push(found);
      i = found.end;
    } else i++;
  }
  return out;
}

// The tags of 稿纸 rows (from gaozhiRows or stripRows): for each row, the tags that start in it,
// [{ col, span, tag }]: col = the box's column, span = how many of the word's boxes are in this
// row (a word cut by the end of a row is tagged on its first part). tagsOf(s): the tags of
// sentence s (tagText of its text).
export function rowTags(rows, tagsOf) {
  const cache = new Map();
  const tags = (s) => {
    if (!cache.has(s)) cache.set(s, tagsOf(s) || []);
    return cache.get(s);
  };
  return rows.map((row) => {
    const out = [];
    row.cells.forEach((cell, col) => {
      if (cell.sentence === null || cell.sentence === undefined || cell.at === null || cell.at === undefined || cell.kind !== 'char') return;
      const tag = tags(cell.sentence).find((t) => t.start === cell.at);
      if (!tag) return;
      let span = 1;
      while (col + span < row.cells.length) {
        const next = row.cells[col + span];
        if (next.sentence !== cell.sentence || next.at === null || next.at >= tag.end) break;
        span++;
      }
      out.push({ col, span, tag });
    });
    return out;
  });
}
