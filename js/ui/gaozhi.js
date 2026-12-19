// The 稿纸 grid of the Passages tab: one box per character and per punctuation mark, a pinyin
// line above every row, drawn with HTML and CSS (css/screens/passages.css). It looks like
// Hanzi Grid's PDF: red box lines, yellow indent boxes, blue punctuation boxes, a mark that may
// not start a row drawn at the right edge of the row's last box.
// The boxes are sized by CSS from the grid's width (container query units), so turning the
// phone sideways makes them bigger without drawing the grid again.
import { h } from './dom.js';

// The pinyin's font size, as a fraction of the box: long syllables (zhuàng) are made smaller so
// they fit over their box.
export function pinyinScale(syllable) {
  const n = [...String(syllable || '')].length;
  return n ? Math.min(0.42, 1.75 / n) : 0.42;
}

// rows: from gaozhiRows() (js/core/gaozhi.js). onTapChar(ch): a character was tapped.
// Returns { el, setPinyin(show) }.
export function gaozhiGrid(rows, { columns, showPinyin = false, onTapChar } = {}) {
  const el = h(
    'div',
    { class: ['gz', showPinyin && 'gz-show-py'], style: { '--cols': String(columns) }, lang: 'zh' },
    rows.map((row) =>
      h(
        'div',
        { class: ['gz-row', row.title && 'gz-title'] },
        row.cells.map((cell) =>
          h('span', { class: 'gz-py', lang: 'zh-Latn', style: cell.pinyin ? { '--k': String(pinyinScale(cell.pinyin)) } : null }, cell.pinyin),
        ),
        row.cells.map((cell) => box(cell, onTapChar)),
      ),
    ),
  );
  return {
    el,
    setPinyin(show) {
      el.classList.toggle('gz-show-py', !!show);
    },
  };
}

function box(cell, onTapChar) {
  const classes = ['gz-box', `gz-${cell.kind}`, cell.joined.length && 'gz-joined'];
  const marks = cell.joined.map((mark, i) => h('span', { class: ['gz-jm', 'print', i && 'gz-jm2'], 'aria-hidden': 'true' }, mark));
  if (cell.kind === 'char') {
    return h(
      'button',
      { type: 'button', class: classes, 'aria-label': cell.ch, dataset: { ch: cell.ch }, onClick: () => onTapChar && onTapChar(cell.ch) },
      h('span', { class: 'gz-ch kai' }, cell.ch),
      marks,
    );
  }
  if (cell.kind === 'mark') {
    return h('span', { class: classes }, h('span', { class: 'gz-ch print' }, cell.ch), marks);
  }
  return h('span', { class: classes });
}
