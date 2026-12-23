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

// Rows of boxes: [{ title, cells: [{ ch, kind, joined, pinyin, sentence }], say, paragraph, ends }].
//   kind: 'char', 'mark', 'indent' or 'empty' (Hanzi Grid's passageRows)
//   joined: the marks drawn at the right edge of this box (a mark that may not start a row)
//   pinyin: the box's syllable in lower case ('' for a mark, an empty box, or where the pinyin
//           does not fit the characters: never shifted, as in Hanzi Grid's answer key)
//   sentence: the index of its sentence (-1 for the title), or null for an empty box
//   at: the box's place in its sentence's text (Hanzi Grid's ref.i), or null
export function gaozhiRows(passage, columns = DEFAULT_COLUMNS) {
  const syllables = new Map();
  const syllablesOf = (s) => {
    if (!syllables.has(s)) {
      const source = s === -1 ? passage.title : (passage.sentences || [])[s];
      syllables.set(s, source && source.pinyin ? alignPinyin(source.text, source.pinyin) : null);
    }
    return syllables.get(s);
  };
  const rows = passageRows(passage, columnsOf(columns)).map((row) => {
    const cells = row.cells.map((cell) => {
      const ref = cell.ref || null;
      const list = ref && cell.kind === 'char' ? syllablesOf(ref.s) : null;
      return {
        ch: cell.ch,
        kind: cell.kind,
        joined: cell.joined,
        pinyin: list && list[ref.i] ? list[ref.i].toLowerCase() : '',
        sentence: ref ? ref.s : null,
        at: ref ? ref.i : null,
      };
    });
    const said = cells.filter((c) => c.sentence !== null);
    const first = said.length ? said[0].sentence : null;
    return {
      title: row.title,
      cells,
      // The sentence a tap on the row's empty boxes reads: the row's last one.
      say: said.length ? said[said.length - 1].sentence : null,
      // A row that starts a paragraph (its 2 indent boxes): the paragraph's number.
      paragraph: cells[0] && cells[0].kind === 'indent' && first !== null && first >= 0 ? passage.sentences[first].paragraph : null,
      ends: [], // the sentences whose last box is in this row (their English goes under it)
    };
  });
  const last = new Map();
  rows.forEach((row, r) => row.cells.forEach((c) => c.sentence !== null && last.set(c.sentence, r)));
  for (const [sentence, r] of [...last].sort((a, b) => a[0] - b[0])) rows[r].ends.push(sentence);
  return rows;
}

// The sentences of paragraph `number`, in order (their indexes).
export function paragraphSentences(passage, number) {
  return (passage.sentences || []).map((s, i) => (s.text && s.paragraph === number ? i : -1)).filter((i) => i >= 0);
}

// The text of sentence `index` (-1 = the title) and its English.
export function sentenceOf(passage, index) {
  const s = index === -1 ? passage.title : (passage.sentences || [])[index];
  return s ? { text: s.text || '', meaning: s.meaning || '' } : { text: '', meaning: '' };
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

// "3 paragraphs · 152 boxes" ("24 words · 29 sentences" for a word list)
export function countsLabel(passage) {
  if (passage.fromWordList) {
    const lines = (passage.sentences || []).filter((s) => s.text);
    const n = (kind) => lines.filter((s) => s.kind === kind).length;
    const words = n('word');
    const sentences = n('example');
    return `${words} ${words === 1 ? 'word' : 'words'} · ${sentences} ${sentences === 1 ? 'sentence' : 'sentences'}`;
  }
  const c = passageCounts(passage);
  const paragraphs = `${c.paragraphs} paragraph${c.paragraphs === 1 ? '' : 's'}`;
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
