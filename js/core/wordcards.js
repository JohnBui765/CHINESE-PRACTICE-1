// The Passages tab's word-list mode: a word list (Hanzi Grid's lesson format: a word line, its
// "= " example sentences and its "> " parts) shown as one card per word, instead of one 稿纸 row
// per line of the file. Asked for on 2026-12-23: the rows looked untidy (deep indents, a row for
// every single character, mostly empty boxes).
//
// A card: the word in large boxes; its parts (the characters, or a sentence's chunks) as small
// tiles on one line; then every "= " sentence under the word or under one of its parts, each
// on its own strip of 稿纸 boxes after one yellow box (a tap on it, or on the strip's empty boxes
// at the end, reads the sentence). The word (or the part) is marked in its sentence.
//
// The lines come from Hanzi Grid's reader (readPassage: `fromWordList`, each line a sentence
// with its kind 'word', 'example' or 'part'), so every line of the file is kept, repeats too.
// The strips use Hanzi Grid's line rules (passageRows through gaozhiRows) with 1 indent box.
// No browser APIs, so Node tests can check it directly.
import { gaozhiRows, columnsOf } from './gaozhi.js';

// How the saved item is shown: 'cards' for a word list, else 'grid' (the 稿纸 of a passage).
// kind: the record's `kind` ('wordlist', 'passage', or missing for one saved before
// 2026-12-23: then a text that reads as a word list is shown as cards).
export function viewOf(kind, passage) {
  if (!passage || !passage.fromWordList) return 'grid';
  return kind === 'passage' ? 'grid' : 'cards';
}

// The boxes of `text` where `word` first stands (its characters in a row), as [start, end) in
// box places (code points), or null. Punctuation in `word` is left out (a sentence entry).
export function focusRange(text, word) {
  const boxes = [...String(text || '')];
  const target = [...String(word || '')].filter((ch) => /[\u3007\u3400-\u4DBF\u4E00-\u9FFF]/.test(ch));
  if (!target.length) return null;
  for (let i = 0; i + target.length <= boxes.length; i++) {
    if (target.every((ch, k) => boxes[i + k] === ch)) return [i, i + target.length];
  }
  return null;
}

// The rows of one sentence's strip: Hanzi Grid's line rules with one (yellow) box before it.
// s: the sentence's index in the passage; focus: [start, end) or null. Each cell also gets
// `focus` (true for the boxes of the marked word); the indent box reads the sentence.
export function stripRows(passage, s, columns, focus = null) {
  const line = passage.sentences[s];
  const one = { title: null, sentences: [{ paragraph: 1, text: line.text, pinyin: line.pinyin, meaning: line.meaning, indent: 1 }] };
  return gaozhiRows(one, columnsOf(columns)).map((row) => ({
    ...row,
    say: row.say === null ? null : s,
    paragraph: null,
    ends: row.ends.map(() => s),
    cells: row.cells.map((cell) => ({
      ...cell,
      sentence: cell.sentence === null ? null : s,
      focus: !!(focus && cell.kind === 'char' && cell.at !== null && cell.at >= focus[0] && cell.at < focus[1]),
    })),
  }));
}

// Box cells for a short text shown on its own (the word of a card, a part's tile): one per
// character or mark, with its syllable. s: the line's index.
export function textCells(passage, s) {
  const line = passage.sentences[s];
  const rows = gaozhiRows({ title: null, sentences: [{ paragraph: 1, text: line.text, pinyin: line.pinyin, meaning: line.meaning, indent: 1 }] }, 20);
  return rows.flatMap((row) => row.cells.filter((c) => c.kind === 'char' || c.kind === 'mark')).map((c) => ({ ...c, sentence: s, focus: false }));
}

// A word as large boxes: at most this many boxes; a longer word (a sentence entry) is shown as
// a strip of ordinary boxes instead.
export const BIG_WORD_BOXES = 6;

// The cards' lines, in the order of the file, without their boxes:
//   [{ head: { s, text, pinyin, meaning, big } | null,
//      parts: [{ s, text, pinyin, meaning }],
//      examples: [{ s, owner }] }]   owner: the head or the part the sentence was written for
// head is null only for lines before the first word. Lines without text are left out.
export function cardLines(passage) {
  const cards = [];
  let card = null;
  let owner = null; // the line a "= " sentence belongs to: the word, or the part above it
  (passage.sentences || []).forEach((line, s) => {
    if (!line.text) return;
    if (line.kind === 'word' || !card) {
      card = { head: null, parts: [], examples: [] };
      cards.push(card);
      owner = null;
    }
    const item = { s, text: line.text, pinyin: line.pinyin || '', meaning: line.meaning || '' };
    // The part of speech the file gives the line (Hanzi Drill, 2026-12-27).
    if (line.partOfSpeech) Object.assign(item, { partOfSpeech: line.partOfSpeech }, line.separable ? { separable: true } : {});
    if (line.kind === 'word') {
      card.head = { ...item, big: [...line.text].length <= BIG_WORD_BOXES };
      owner = card.head;
    } else if (line.kind === 'part') {
      card.parts.push(item);
      owner = item;
    } else {
      card.examples.push({ s, owner });
    }
  });
  return cards;
}

// The cards with their strips: [{ head, parts, strips: [{ s, label, rows }] }]. A strip's
// label is the part its sentence was written for ('' for the word's own sentences); the word
// (or that part) is marked in it (focus).
export function wordCards(passage, columns) {
  const cols = columnsOf(columns);
  return cardLines(passage).map(({ head, parts, examples }) => ({
    head,
    parts,
    strips: examples.map(({ s, owner }) => ({
      s,
      label: owner && owner !== head ? owner.text : '',
      rows: stripRows(passage, s, cols, owner ? focusRange(passage.sentences[s].text, owner.text) : null),
    })),
  }));
}

// The lines of a word list that have a part of speech, as entries for the word-class index
// (js/core/postags.js): the passage's own labels come first.
export function ownLabelled(passage) {
  return (passage?.sentences || [])
    .filter((line) => line.partOfSpeech && line.kind !== 'example' && line.text)
    .map((line, k) => ({ id: `wl-pos:${k}`, lookup: true, depth: 0, word: line.text, pinyin: line.pinyin || '', meaning: line.meaning || '', partOfSpeech: line.partOfSpeech, separable: !!line.separable }));
}

// The word page of a card's word or of one of its parts (line s), from the file itself: its
// pinyin, meaning and first sentence, and (for the word) its parts. { entry, entries }, or
// null for a sentence's line. Look-up entries: no progress.
export function lineEntry(passage, s) {
  const toEntry = (item, depth, card) => {
    const first = card.examples.find((x) => x.owner === item);
    const ex = first ? passage.sentences[first.s] : null;
    return {
      id: `wl:${item.s}`,
      word: item.text,
      pinyin: item.pinyin,
      meaning: item.meaning,
      depth,
      lookup: true,
      example: ex ? ex.text : '',
      examplePinyin: ex ? ex.pinyin || '' : '',
      exampleMeaning: ex ? ex.meaning || '' : '',
      ...(item.partOfSpeech ? { partOfSpeech: item.partOfSpeech } : {}),
      ...(item.separable ? { separable: true } : {}),
    };
  };
  for (const card of cardLines(passage)) {
    const parts = card.parts.map((p) => toEntry(p, 1, card));
    if (card.head && card.head.s === s) {
      const entry = toEntry(card.head, 0, card);
      return { entry, entries: [entry, ...parts] };
    }
    const k = card.parts.findIndex((p) => p.s === s);
    if (k >= 0) return { entry: parts[k], entries: [parts[k]] };
  }
  return null;
}
