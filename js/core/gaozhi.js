// The Passages tab: a passage laid out on 稿纸 (gǎozhǐ) composition paper, as data for the screen.
// The reading and the line rules are Hanzi Grid's own (js/core/grid/, copied unchanged), so the
// same AI reply gives the same rows here as on Hanzi Grid's PDF: the title centred, 2 empty
// boxes at each paragraph, ，。 never at the start of a row, “ never at its end, …… kept whole.
// This file only adds each box's pinyin (the answer key's, from alignPinyin) and a few counts.
// No browser APIs, so Node tests can check it directly.
import { passageRows, alignPinyin, passageChecks, readPassage } from './grid/passage.js';
import { chineseChars } from './grid/extract.js';

// Boxes per row: 18 matches Hanzi Grid's 10 mm PDF (its default), 15 the 12 mm one, 20 the
// 8.5 mm one.
export const PASSAGE_COLUMNS = [15, 18, 20];
export const DEFAULT_COLUMNS = 18;

export const columnsOf = (value) => (PASSAGE_COLUMNS.includes(Number(value)) ? Number(value) : DEFAULT_COLUMNS);

export { readPassage };

// Rows of boxes: [{ title, cells: [{ ch, kind, joined, pinyin, sentence }] }].
//   kind: 'char', 'mark', 'indent' or 'empty' (Hanzi Grid's passageRows)
//   joined: the marks drawn at the right edge of this box (a mark that may not start a row)
//   pinyin: the box's syllable in lower case ('' for a mark, an empty box, or where the pinyin
//           does not fit the characters: never shifted, as in Hanzi Grid's answer key)
//   sentence: the index of its sentence (-1 for the title), or null for an empty box
export function gaozhiRows(passage, columns = DEFAULT_COLUMNS) {
  const syllables = new Map();
  const syllablesOf = (s) => {
    if (!syllables.has(s)) {
      const source = s === -1 ? passage.title : (passage.sentences || [])[s];
      syllables.set(s, source && source.pinyin ? alignPinyin(source.text, source.pinyin) : null);
    }
    return syllables.get(s);
  };
  return passageRows(passage, columnsOf(columns)).map((row) => ({
    title: row.title,
    cells: row.cells.map((cell) => {
      const ref = cell.ref || null;
      const list = ref && cell.kind === 'char' ? syllablesOf(ref.s) : null;
      return {
        ch: cell.ch,
        kind: cell.kind,
        joined: cell.joined,
        pinyin: list && list[ref.i] ? list[ref.i].toLowerCase() : '',
        sentence: ref ? ref.s : null,
      };
    }),
  }));
}

// Counts for the Passages tab: { boxes, characters, sentences, paragraphs }.
export function passageCounts(passage) {
  const sentences = (passage.sentences || []).filter((s) => s.text);
  return {
    boxes: sentences.reduce((sum, s) => sum + [...s.text].length, 0),
    characters: new Set([...chineseChars(sentences.map((s) => s.text).join(''))]).size,
    sentences: sentences.length,
    paragraphs: new Set(sentences.map((s) => s.paragraph)).size,
  };
}

// "3 paragraphs · 152 boxes"
export function countsLabel(passage) {
  const c = passageCounts(passage);
  const paragraphs = `${c.paragraphs} ${c.paragraphs === 1 ? 'paragraph' : 'paragraphs'}`;
  const boxes = `${c.boxes} ${c.boxes === 1 ? 'box' : 'boxes'}`;
  return `${paragraphs} · ${boxes}`;
}

// Hanzi Grid's checks (warnings and errors per sentence), with the app's character lists.
// sets = { common, fonts } from data/chars.js, or null.
export function checksFor(passage, sets, columns = DEFAULT_COLUMNS) {
  return passageChecks(passage, { fontChars: sets?.fonts, common: sets?.common, columns: columnsOf(columns) });
}

// Whether a reading can be saved: { ok, reason }.
export function canSave(passage, checks) {
  if (!passage) return { ok: false, reason: '' };
  if (passage.continueFrom) return { ok: false, reason: 'unfinished' };
  if (passage.echoedExample) return { ok: false, reason: 'example' };
  if (!(passage.sentences || []).some((s) => s.text)) return { ok: false, reason: 'empty' };
  if (checks && checks.errors.length) return { ok: false, reason: 'errors' };
  return { ok: true, reason: '' };
}
