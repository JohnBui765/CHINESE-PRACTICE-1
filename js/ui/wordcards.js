// The Passages tab's word-list mode on screen: one card per word (js/core/wordcards.js says
// what goes on a card). Each card is a size container, so its 稿纸 boxes are sized from its own
// width, like the passage grid (css/screens/passages.css, the wl- classes).
//   - the word in large boxes after one yellow box (a tap on it says the word); its pinyin and
//     meaning beside it, hidden until Pinyin or Translation is on (read it natively first)
//   - its parts as small tiles on one line, each with its pinyin and meaning (hidden the same way)
//   - each sentence on a strip of boxes after one yellow box; the word (or the part the sentence
//     was written for) in grey ink on a faint grey wash
// The boxes carry the same data attributes as the passage grid (data-ch, data-s, data-say,
// data-i), so the passage page's tap, long press, hold-and-drag and sound work unchanged; each
// word, tile and strip is its own drag group (data-g).
// Returns the same API as gaozhiGrid.
import { h } from './dom.js';
import { boxSet } from './gaozhi.js';
import { wordCards, stripRows, textCells } from '../core/wordcards.js';
import { posTag } from './pos.js';
import { rowTags, tagText, posOf } from '../core/postags.js';
import { posRows } from '../core/pos.js';

const YELLOW = { ch: '', kind: 'indent', joined: [], pinyin: '', sentence: null };

// index: the word-class index (js/core/postags.js) for the tags under the sentences; the word and
// its tiles get the file's own part of speech in a box beside them (Hanzi Drill, 2026-12-27);
// the word falls back to the index, so it has a box whenever its sentences tag it.
// They show while showPos is on.
export function wordCardsView(passage, { columns, showPinyin = false, compare = false, translation = false, showPos = false, index = null } = {}) {
  const boxes = boxSet();
  const tagsOf = (rows) => (index ? rowTags(rows, (s) => tagText(passage.sentences[s] && passage.sentences[s].text, index)) : null);
  // The word's box: the label the file gives its line, else the one its sentences' tags use (the
  // owner's lists, then the HSK dictionary), so the word never lacks a box its sentences have.
  const labelled = (item) => {
    if (!item) return null;
    if (item.partOfSpeech) return item;
    const hit = posOf(item.text, index);
    return hit ? { ...item, partOfSpeech: hit.partOfSpeech, ...(hit.separable ? { separable: true } : {}) } : null;
  };
  const bigTag = (head) => {
    const item = labelled(head);
    if (!item) return null;
    const many = posRows(item.partOfSpeech).length > 1;
    return h('div', { class: ['wl-pos', 'wl-pos-big', many && 'wl-pos-many'] }, posTag(item, { size: 'big', button: true }));
  };
  let group = 0;
  const englishOf = (i) => (passage.sentences[i] && passage.sentences[i].meaning) || '';
  const gloss = (pinyin, meaning, cls) =>
    h('div', { class: ['wl-gloss', cls] }, pinyin ? h('span', { class: 'wl-py', lang: 'zh-Latn' }, pinyin) : null, meaning ? h('span', { class: 'wl-mean', lang: 'en' }, meaning) : null);

  const cards = wordCards(passage, columns).map((card) => {
    const parts = [];
    const { head } = card;
    if (head && head.big) {
      const { kai, sys } = boxes.block([YELLOW, ...textCells(passage, head.s)], group++, head.s);
      parts.push(
        h(
          'div',
          { class: 'wl-head' },
          h('div', { class: 'wl-word', style: { '--n': String(kai.length) } }, kai, sys),
          bigTag(head),
          gloss(head.pinyin, head.meaning, 'wl-head-gloss'),
        ),
      );
    } else if (head) {
      // A long word (a sentence entry): an ordinary strip, its pinyin over the boxes.
      const rows = stripRows(passage, head.s, columns);
      parts.push(h('div', { class: 'wl-head wl-head-long' }, boxes.rows(rows, englishOf, group++, tagsOf(rows)), bigTag(head)));
    }
    if (card.parts.length) {
      parts.push(
        h(
          'div',
          { class: 'wl-parts' },
          card.parts.map((part) => {
            const { kai, sys } = boxes.block(textCells(passage, part.s), group++);
            const tag = part.partOfSpeech ? h('div', { class: 'wl-pos wl-pos-tile' }, posTag(part, { size: 'small', button: true })) : null;
            return h('div', { class: 'wl-tile' }, h('div', { class: 'wl-word', style: { '--n': String(kai.length) } }, kai, sys), tag, gloss(part.pinyin, part.meaning));
          }),
        ),
      );
    }
    for (const strip of card.strips) {
      parts.push(
        h(
          'div',
          { class: 'wl-strip' },
          strip.label ? h('div', { class: 'wl-label kai', lang: 'zh' }, strip.label) : null,
          boxes.rows(strip.rows, englishOf, group++, tagsOf(strip.rows)),
        ),
      );
    }
    return h('div', { class: 'wl-card' }, h('div', { class: 'gz', style: { '--cols': String(columns) } }, parts));
  });

  const el = h('div', { class: ['wl-list', showPinyin && 'gz-show-py', compare && 'gz-compare', translation && 'gz-show-tr', showPos && 'gz-show-pos'], lang: 'zh-CN' }, cards);
  return boxes.view(el);
}
