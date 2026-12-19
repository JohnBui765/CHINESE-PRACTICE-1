// The 稿纸 grid of the Passages tab: one box per character and per punctuation mark, a pinyin
// line above every row, drawn with HTML and CSS (css/screens/passages.css). It looks like
// Hanzi Grid's PDF: red box lines, yellow indent boxes, blue punctuation boxes, a mark that may
// not start a row drawn at the right edge of the row's last box.
// The boxes are sized by CSS from the grid's width (container query units), so turning the
// phone sideways makes them bigger without drawing the grid again.
//
// Also here: the touch gestures on the grid (a tap, a long press, never set off by scrolling)
// and the stroke pop-up, a large 田字格 card over the page that writes the tapped character, drawn
// as on the Families tab.
import { h } from './dom.js';
import { familyGlyph } from './glyph.js';
import { strokeData } from '../data/strokes.js';

// The pinyin's font size, as a fraction of the box: long syllables (zhuàng) are made smaller so
// they fit over their box.
export function pinyinScale(syllable) {
  const n = [...String(syllable || '')].length;
  return n ? Math.min(0.42, 1.75 / n) : 0.42;
}

// rows: from gaozhiRows() (js/core/gaozhi.js). Each row is one CSS grid with three lines: the
// pinyin, the boxes in KaiTi, and the same boxes in the device's print typeface (shown only in
// Compare mode, where the pinyin line is hidden). A character's box carries data-ch (a tap shows
// its strokes); every box of a sentence data-s (it glows while the sentence is read); a
// punctuation box and the empty boxes of a row data-say (a tap reads that sentence); the indent
// boxes of a paragraph data-para (a tap reads the paragraph; the first holds a faint speaker).
// englishOf(sentence): the English shown under the row where the sentence ends (Translation).
// Returns { el, setPinyin(show), setCompare(on), setTranslation(on) }.
export function gaozhiGrid(rows, { columns, showPinyin = false, compare = false, translation = false, englishOf = () => '' } = {}) {
  const parts = [];
  for (const row of rows) {
    parts.push(
      h(
        'div',
        { class: ['gz-row', row.title && 'gz-title'] },
        row.cells.map((cell) =>
          h('span', { class: 'gz-py', lang: 'zh-Latn', style: cell.pinyin ? { '--k': String(pinyinScale(cell.pinyin)) } : null }, cell.pinyin),
        ),
        row.cells.map((cell, i) => box(cell, 'kai', row, i)),
        row.cells.map((cell, i) => box(cell, 'sys', row, i)),
      ),
    );
    const english = row.ends.map((s) => englishOf(s)).filter(Boolean);
    if (english.length) parts.push(h('div', { class: 'gz-tr', lang: 'en' }, english.map((t) => h('span', null, t))));
  }
  const el = h(
    'div',
    { class: ['gz', showPinyin && 'gz-show-py', compare && 'gz-compare', translation && 'gz-show-tr'], style: { '--cols': String(columns) }, lang: 'zh-CN' },
    parts,
  );
  return {
    el,
    setPinyin(show) {
      el.classList.toggle('gz-show-py', !!show);
    },
    setCompare(on) {
      el.classList.toggle('gz-compare', !!on);
    },
    setTranslation(on) {
      el.classList.toggle('gz-show-tr', !!on);
    },
  };
}

// The speaker drawn faintly in a paragraph's first indent box.
const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

// font: 'kai' (the handwriting row) or 'sys' (the print row of Compare mode).
function box(cell, font, row, i) {
  const line = font === 'kai' ? 'gz-box' : 'gz-box gz-print';
  const classes = [line, `gz-${cell.kind}`, cell.joined.length && 'gz-joined'];
  const markFont = font === 'kai' ? 'print' : 'sys';
  const marks = cell.joined.map((mark, k) => h('span', { class: ['gz-jm', markFont, k && 'gz-jm2'], 'aria-hidden': 'true' }, mark));
  const s = cell.sentence;
  if (cell.kind === 'char') {
    return h('span', { class: classes, role: 'button', 'aria-label': cell.ch, dataset: { ch: cell.ch, s } }, h('span', { class: ['gz-ch', font] }, cell.ch), marks);
  }
  if (cell.kind === 'mark') {
    return h('span', { class: classes, role: 'button', 'aria-label': 'Hear the sentence', dataset: { s, say: s } }, h('span', { class: ['gz-ch', markFont] }, cell.ch), marks);
  }
  if (cell.kind === 'indent' && row.paragraph !== null) {
    const el = h('span', { class: classes, role: 'button', 'aria-label': 'Hear the paragraph', dataset: { para: row.paragraph } });
    if (i === 0 && font === 'kai') el.insertAdjacentHTML('beforeend', `<span class="gz-spk">${SPEAKER}</span>`);
    return el;
  }
  if (cell.kind === 'empty' && row.say !== null) {
    return h('span', { class: classes, dataset: { say: row.say } });
  }
  return h('span', { class: classes });
}

/* ---------- gestures ---------- */

export const HOLD_MS = 450; // a press this long is a long press
const MOVE_PX = 10; // a finger that moves further is scrolling

// Taps and long presses on the character boxes of `el`. onTap(box) on a quick tap (the browser's
// own click, which never fires after a scroll); onHold(box) once a press has lasted HOLD_MS
// without moving; the click that follows a long press is swallowed. Returns a function that
// removes the listeners.
export function boxGestures(el, { onTap, onHold }) {
  let timer = 0;
  let start = null;
  let held = false;
  const target = (e) => e.target.closest && e.target.closest('[data-ch]');
  const cancel = () => {
    clearTimeout(timer);
    timer = 0;
    start = null;
  };
  const down = (e) => {
    if (e.button > 0) return;
    const b = target(e);
    cancel();
    held = false;
    if (!b) return;
    start = { x: e.clientX, y: e.clientY, box: b };
    timer = setTimeout(() => {
      timer = 0;
      held = true;
      const box = start?.box;
      start = null;
      if (box) onHold(box);
    }, HOLD_MS);
  };
  const move = (e) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_PX) cancel();
  };
  const click = (e) => {
    if (held) {
      held = false;
      e.preventDefault();
      return;
    }
    const b = target(e);
    if (b) onTap(b);
  };
  const menu = (e) => e.preventDefault(); // no copy menu or picture preview on a long press
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('click', click);
  el.addEventListener('contextmenu', menu);
  return () => {
    cancel();
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', cancel);
    el.removeEventListener('pointercancel', cancel);
    el.removeEventListener('click', click);
    el.removeEventListener('contextmenu', menu);
  };
}

/* ---------- the stroke pop-up ---------- */

// The speeds of the speed bar: how fast the strokes are written (1 = as on the Families tab).
export const STROKE_SPEEDS = {
  slow: { speed: 0.5 },
  normal: { speed: 1 },
  fast: { speed: 2 },
};

// The pop-up's size in px, in proportion to the passage: about 4½ boxes of `boxWidth` px, at
// least 120 px (small boxes on a phone) and at most 220 px (big boxes on a computer).
export function popupSize(boxWidth) {
  return Math.round(Math.max(120, Math.min(220, boxWidth * 4.5)));
}

// Where the pop-up goes, given the tapped box and the visible area (rects relative to the
// screen): centred over the box and above it, or below it when there is no room above; never
// past the edges. Returns { left, top, below }.
export function popupPlace(boxRect, area, size, gap = 10, margin = 8) {
  const cx = boxRect.left + boxRect.width / 2;
  const left = Math.round(Math.min(area.right - size - margin, Math.max(area.left + margin, cx - size / 2)));
  const above = boxRect.top - gap - size;
  const below = above < area.top + margin;
  const top = Math.round(below ? Math.min(boxRect.bottom + gap, area.bottom - size - margin) : above);
  return { left, top, below };
}

// host: the screen element (the pop-up is placed inside it); scroller: its scrolling part.
// speedOf(): 'slow' | 'normal' | 'fast'. The character is drawn as on the Families tab: from its
// stroke data, in a card with the dashed 田 lines, written stroke by stroke (familyGlyph, plain
// SVG: nothing to pool, nothing left behind). Returns { show(boxEl), hide(), replay(), isOpen() }.
export function strokePopup(host, scroller, { speedOf }) {
  const el = h('div', { class: 'gz-pop', hidden: true, role: 'dialog', 'aria-label': 'Stroke order' });
  host.appendChild(el);
  let glyph = null;
  let current = null; // the box element shown
  let run = 0; // the newest show(); an older one that finishes loading later does nothing

  function mark(on) {
    if (current) current.classList.toggle('gz-tapped', on);
  }

  function drop() {
    if (glyph) glyph.stop();
    glyph = null;
  }

  async function show(boxEl) {
    const ch = boxEl.dataset.ch;
    if (current === boxEl && !el.hidden) return replay();
    mark(false);
    current = boxEl;
    mark(true);
    const id = ++run;
    const hostRect = host.getBoundingClientRect();
    const scrollRect = scroller.getBoundingClientRect();
    const r = boxEl.getBoundingClientRect();
    const size = popupSize(r.width);
    const rel = (x) => ({ left: x.left - hostRect.left, right: x.right - hostRect.left, top: x.top - hostRect.top, bottom: x.bottom - hostRect.top, width: x.width, height: x.height });
    const place = popupPlace(rel(r), rel(scrollRect), size);
    Object.assign(el.style, { left: `${place.left}px`, top: `${place.top}px`, width: `${size}px`, height: `${size}px` });
    el.classList.toggle('below', place.below);
    const data = await strokeData(ch);
    if (id !== run) return;
    drop();
    if (data) {
      const { speed } = STROKE_SPEEDS[speedOf()] || STROKE_SPEEDS.normal;
      glyph = familyGlyph(data, size, { inherited: data.strokes.map((_, i) => i), label: ch, speed });
      el.replaceChildren(glyph.el);
      el.hidden = false;
      glyph.play();
    } else {
      // Not one of the 3,500 common characters: no stroke data, the character itself.
      el.replaceChildren(
        h('span', { class: 'gz-pop-still kai', lang: 'zh', style: { fontSize: `${Math.round(size * 0.7)}px` } }, ch),
        h('span', { class: 'gz-pop-note' }, 'No stroke order for this character'),
      );
      el.hidden = false;
    }
  }

  function replay() {
    if (glyph) glyph.play();
  }

  function hide() {
    run++;
    mark(false);
    current = null;
    el.hidden = true;
    drop();
    el.replaceChildren();
  }

  el.addEventListener('click', () => replay());

  return { show, hide, replay, isOpen: () => !el.hidden, el };
}
