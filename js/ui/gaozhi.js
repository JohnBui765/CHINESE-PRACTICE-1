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
import { strokeSpeed } from './speed.js';
import { strokeData } from '../data/strokes.js';
import { radicalStrokes } from '../data/parts.js';
import { posTag } from './pos.js';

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
// boxes of a paragraph data-para (a tap reads the paragraph). No speaker icon (the owner's
// choice, 2026-12-23): the yellow boxes and the empty boxes are the sound buttons.
// Every character and punctuation box also carries data-i, its place in reading order (the same
// number on its print twin), for hold-and-drag.
// englishOf(sentence): the English shown under the row where the sentence ends (Translation).
// Returns { el, setPinyin(show), setCompare(on), setTranslation(on), boxesBetween(a, b),
// textBetween(a, b) }: the boxes and the text from place a to place b (either order).
// tags: rowTags() for each row (js/core/postags.js), or null: the part-of-speech tags drawn in a
// fourth line under the boxes (Hanzi Drill, 2026-12-27), shown while showPos is on.
export function gaozhiGrid(rows, { columns, showPinyin = false, compare = false, translation = false, showPos = false, tags = null, englishOf = () => '' } = {}) {
  const boxes = boxSet();
  const parts = boxes.rows(rows, englishOf, null, tags);
  const el = h(
    'div',
    { class: ['gz', showPinyin && 'gz-show-py', compare && 'gz-compare', translation && 'gz-show-tr', showPos && 'gz-show-pos'], style: { '--cols': String(columns) }, lang: 'zh-CN' },
    parts,
  );
  return boxes.view(el);
}

// The boxes of one view (a passage's grid, or the cards of a word list), numbered in reading
// order for hold-and-drag:
//   rows(rows, englishOf, group): the elements of 稿纸 rows (and their Translation lines)
//   block(cells, group, say): { kai, sys }: the boxes of a short text on their own (a card's
//     word, a part's tile), without rows; say: the sentence its yellow box reads, or null
//   view(el): the API of gaozhiGrid for an element that holds them all
// group: boxes of one group carry data-g; hold-and-drag stays inside its group.
export function boxSet() {
  const texts = []; // texts[i]: the text of box i (a character with the marks joined to it, or a mark)
  const boxes = []; // boxes[i]: its KaiTi box and its print box
  const placesOf = (cells) =>
    cells.map((cell) => {
      if (cell.kind !== 'char' && cell.kind !== 'mark') return null;
      texts.push(cell.ch + cell.joined.join(''));
      boxes.push([]);
      return texts.length - 1;
    });
  const pair = (cells, row, group) => {
    const places = placesOf(cells);
    const kai = cells.map((cell, i) => box(cell, 'kai', row, i, places[i], group));
    const sys = cells.map((cell, i) => box(cell, 'sys', row, i, places[i], group));
    places.forEach((place, i) => {
      if (place !== null) boxes[place].push(kai[i], sys[i]);
    });
    return { kai, sys };
  };
  const span = (a, b) => [Math.max(0, Math.min(a, b)), Math.min(texts.length - 1, Math.max(a, b))];
  return {
    rows(rows, englishOf = () => '', group = null, tags = null) {
      const parts = [];
      rows.forEach((row, r) => {
        const { kai, sys } = pair(row.cells, row, group);
        parts.push(
          h(
            'div',
            { class: ['gz-row', row.title && 'gz-title'] },
            row.cells.map((cell) =>
              h('span', { class: 'gz-py', lang: 'zh-Latn', style: cell.pinyin ? { '--k': String(pinyinScale(cell.pinyin)) } : null }, cell.pinyin),
            ),
            kai,
            sys,
            tagCells(tags && tags[r]),
          ),
        );
        const english = row.ends.map((s) => englishOf(s)).filter(Boolean);
        if (english.length) parts.push(h('div', { class: 'gz-tr', lang: 'en' }, english.map((t) => h('span', null, t))));
      });
      return parts;
    },
    block(cells, group = null, say = null) {
      return pair(cells, { say, paragraph: null }, group);
    },
    view(el) {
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
        setPos(on) {
          el.classList.toggle('gz-show-pos', !!on);
        },
        boxesBetween(a, b) {
          const [from, to] = span(a, b);
          return boxes.slice(from, to + 1).flat();
        },
        textBetween(a, b) {
          const [from, to] = span(a, b);
          return texts.slice(from, to + 1).join('');
        },
      };
    },
  };
}

// The corner button's icon on the passage page: three sliders (view and stroke speed).
export const CONTROLS_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/></g><g fill="currentColor"><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="12" r="2.2"/><circle cx="17" cy="17" r="2.2"/></g></svg>';

// The part-of-speech tags of one row, in its fourth grid line: each under its word's boxes. A
// word of one box shows the term's first character (名); two boxes the term (名词); three or
// more the term and the abbreviation.
export function tagCells(list) {
  if (!list || !list.length) return [];
  return list.map(({ col, span, tag }) =>
    h('span', { class: 'gz-pos', style: { gridColumn: `${col + 1} / span ${span}` } }, posTag(tag, { size: 'small', short: span === 1, first: true, abbr: span >= 3, button: true })),
  );
}

// font: 'kai' (the handwriting row) or 'sys' (the print row of Compare mode).
// place: the box's data-i (null for indent and empty boxes). group: its data-g, or null.
// A cell with `focus` (a word list's word in its sentence) gets gz-focus.
function box(cell, font, row, i, place, group = null) {
  const line = font === 'kai' ? 'gz-box' : 'gz-box gz-print';
  const classes = [line, `gz-${cell.kind}`, cell.joined.length && 'gz-joined', cell.focus && 'gz-focus'];
  const markFont = font === 'kai' ? 'print' : 'sys';
  const marks = cell.joined.map((mark, k) => h('span', { class: ['gz-jm', markFont, k && 'gz-jm2'], 'aria-hidden': 'true' }, mark));
  const s = cell.sentence;
  const g = group === null ? undefined : group;
  if (cell.kind === 'char') {
    return h('span', { class: classes, role: 'button', 'aria-label': cell.ch, dataset: { ch: cell.ch, s, i: place, g } }, h('span', { class: ['gz-ch', font] }, cell.ch), marks);
  }
  if (cell.kind === 'mark') {
    return h('span', { class: classes, role: 'button', 'aria-label': 'Hear the sentence', dataset: { s, say: s, i: place, g } }, h('span', { class: ['gz-ch', markFont] }, cell.ch), marks);
  }
  if (cell.kind === 'indent' && row.paragraph !== null) {
    return h('span', { class: classes, role: 'button', 'aria-label': 'Hear the paragraph', dataset: { para: row.paragraph } });
  }
  // A word list's strip: its one yellow box reads the sentence.
  if (cell.kind === 'indent' && row.say !== null) {
    return h('span', { class: classes, role: 'button', 'aria-label': 'Hear the sentence', dataset: { say: row.say } });
  }
  if (cell.kind === 'empty' && row.say !== null) {
    return h('span', { class: classes, dataset: { say: row.say } });
  }
  return h('span', { class: classes });
}

/* ---------- gestures ---------- */

export const HOLD_MS = 450; // a press this long is a long press
const MOVE_PX = 10; // a finger that moves further before then is scrolling

// Taps, long presses and hold-and-drag on the character boxes of `el`.
//   - onTap(box): a quick tap (the browser's own click, which never fires after a scroll).
//   - A press that lasts HOLD_MS without moving picks its box: onPicking(first, last) (the box
//     glows). Dragging then (the page does not scroll) moves `last` to the box under the finger,
//     in reading order, across rows, punctuation included (boxes with data-i).
//   - On lift: onPick(first, last) when the finger went to another box, else onHold(first).
//   - Without onPick, a long press calls onHold(box) at once (no drag).
// onPicking(null) clears the glow. The click that follows a long press is swallowed (also for
// the grid's other click listeners). Returns a function that removes the listeners.
export function boxGestures(el, { onTap, onHold, onPick = null, onPicking = () => {}, pointAt = defaultPointAt }) {
  let timer = 0;
  let start = null; // a press that may become a long press
  let pick = null; // { first, last, moved } while picking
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
    pick = null;
    held = false;
    if (!b) return;
    start = { x: e.clientX, y: e.clientY, box: b };
    timer = setTimeout(() => {
      timer = 0;
      held = true;
      const box = start?.box;
      start = null;
      if (!box) return;
      if (!onPick) return onHold(box);
      pick = { first: box, last: box, moved: false };
      onPicking(box, box);
    }, HOLD_MS);
  };
  const move = (e) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_PX) cancel();
    if (!pick) return;
    const hit = pointAt(e.clientX, e.clientY);
    const b = hit && hit.closest && hit.closest('[data-i]');
    if (!b || !el.contains(b) || b === pick.last) return;
    if (b.dataset.i === pick.last.dataset.i) return; // the twin of the same box (Compare)
    if (b.dataset.g !== pick.first.dataset.g) return; // a word list: one sentence (or word) at a time
    pick.last = b;
    if (b.dataset.i !== pick.first.dataset.i) pick.moved = true;
    onPicking(pick.first, pick.last);
  };
  const up = () => {
    cancel();
    if (!pick) return;
    const { first, last, moved } = pick;
    pick = null;
    onPicking(null);
    if (moved) onPick(first, last);
    else onHold(first);
  };
  const lost = () => {
    cancel();
    if (!pick) return;
    pick = null;
    onPicking(null);
  };
  // While picking, a moving finger drags the selection, not the page.
  const touchMove = (e) => {
    if (pick && e.cancelable) e.preventDefault();
  };
  const click = (e) => {
    if (held) {
      held = false;
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const b = target(e);
    if (b) onTap(b);
  };
  const menu = (e) => e.preventDefault(); // no copy menu or picture preview on a long press
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', lost);
  el.addEventListener('touchmove', touchMove, { passive: false });
  el.addEventListener('click', click);
  el.addEventListener('contextmenu', menu);
  return () => {
    cancel();
    pick = null;
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', lost);
    el.removeEventListener('touchmove', touchMove);
    el.removeEventListener('click', click);
    el.removeEventListener('contextmenu', menu);
  };
}

// The element under the finger. A touch keeps sending its events to the box where it started,
// so the box under the finger is looked up by position.
function defaultPointAt(x, y) {
  return typeof document !== 'undefined' && document.elementFromPoint ? document.elementFromPoint(x, y) : null;
}

/* ---------- the stroke pop-up ---------- */

// The pop-up's size in px, in proportion to the passage: about 4½ boxes of `boxWidth` px, at
// least 120 px (small boxes on a phone) and at most 220 px (big boxes on a computer).
export function popupSize(boxWidth) {
  return Math.round(Math.max(120, Math.min(220, boxWidth * 4.5)));
}

// Where the pop-up goes, given the tapped box and the visible area (rects relative to the
// screen): centred over the box and above it, or below it when there is no room above; never
// past the edges, and never over `avoid` (the corner button: then it moves up). Returns
// { left, top, below }.
// size: the pop-up's width; height: its height (the same for one square box).
export function popupPlace(boxRect, area, size, gap = 10, margin = 8, avoid = null, height = size) {
  const cx = boxRect.left + boxRect.width / 2;
  const left = Math.round(Math.min(area.right - size - margin, Math.max(area.left + margin, cx - size / 2)));
  const above = boxRect.top - gap - height;
  const below = above < area.top + margin;
  let top = Math.round(below ? Math.min(boxRect.bottom + gap, area.bottom - height - margin) : above);
  const overlaps = avoid && left < avoid.right && left + size > avoid.left && top < avoid.bottom && top + height > avoid.top;
  if (overlaps) top = Math.round(Math.max(area.top + margin, avoid.top - gap - height));
  return { left, top, below: top > boxRect.top };
}

// The boxes of a pop-up that writes several characters together (a part-of-speech term such as
// 名词, or every term of 动词/介词): `terms` = the characters of each term. Each box is `size`
// (the one-character size) or smaller, so the row fits `room` px; never below MIN_CELL. Returns
// { cell, width, gaps: [the left of each box] } (Hanzi Drill, 2026-12-27).
export const CELL_GAP = 6;
export const TERM_GAP = 16;
export const MIN_CELL = 44;
export function popupCells(terms, size, room) {
  const n = terms.reduce((a, t) => a + t.length, 0);
  const between = (n - terms.length) * CELL_GAP + (terms.length - 1) * TERM_GAP;
  const cell = Math.floor(Math.max(MIN_CELL, Math.min(size, (room - between) / Math.max(1, n))));
  const lefts = [];
  let x = 0;
  terms.forEach((term, t) => {
    if (t) x += TERM_GAP - CELL_GAP;
    for (let k = 0; k < term.length; k++) {
      lefts.push(x);
      x += cell + CELL_GAP;
    }
  });
  return { cell, width: x - CELL_GAP, lefts };
}

// host: the screen element (the pop-up is placed inside it); scroller: its scrolling part.
// The strokes are written at the app's shared stroke speed (strokeSpeed, js/ui/speed.js), read at
// every stroke. avoid(): a rect (relative to the screen) the pop-up keeps
// clear of, such as the corner button, or null. The character is drawn by the stroke player
// (familyGlyph: its radical black, the rest orange, the outline, the green pen dot and the
// stroke's number), in a card with the dashed 田 lines (plain SVG: nothing to pool, nothing left
// behind). Returns { show(boxEl), hide(), replay(), isOpen() }.
export function strokePopup(host, scroller, { avoid = () => null } = {}) {
  const el = h('div', { class: 'gz-pop', hidden: true, role: 'dialog', 'aria-label': 'Stroke order' });
  host.appendChild(el);
  let glyphs = []; // one stroke player per box (several for a part-of-speech term)
  let current = null; // the box element shown
  let run = 0; // the newest show(); an older one that finishes loading later does nothing

  function mark(on) {
    if (current) current.classList.toggle('gz-tapped', on);
  }

  function drop() {
    for (const glyph of glyphs) glyph.stop();
    glyphs = [];
  }

  // boxEl: a character's box (data-ch), or a part-of-speech tag (data-pos-chars: 名词, or
  // 动词/介词): then every character gets its own box, in one row, and all are written at the
  // same time (Hanzi Drill, 2026-12-27, the owner's wish).
  async function show(boxEl) {
    const tag = !!boxEl.dataset.posChars;
    const terms = (boxEl.dataset.posChars || boxEl.dataset.ch || '')
      .split('/')
      .map((t) => [...t])
      .filter((t) => t.length);
    const chars = terms.flat();
    if (!chars.length) return;
    if (current === boxEl && !el.hidden) return replay();
    mark(false);
    current = boxEl;
    mark(true);
    const id = ++run;
    const hostRect = host.getBoundingClientRect();
    const scrollRect = scroller.getBoundingClientRect();
    const r = boxEl.getBoundingClientRect();
    const size = popupSize(tag ? Math.max(r.height * 0.9, 22) : r.width);
    const { cell, width, lefts } = popupCells(terms, size, scrollRect.width - 16);
    const rel = (x) => ({ left: x.left - hostRect.left, right: x.right - hostRect.left, top: x.top - hostRect.top, bottom: x.bottom - hostRect.top, width: x.width, height: x.height });
    const keep = avoid();
    const place = popupPlace(rel(r), rel(scrollRect), width, 10, 8, keep ? rel(keep) : null, cell);
    Object.assign(el.style, { left: `${place.left}px`, top: `${place.top}px`, width: `${width}px`, height: `${cell}px` });
    el.classList.toggle('below', place.below);
    el.classList.toggle('gz-pop-row', chars.length > 1);
    // Every character's data first, so all the boxes start at the same moment.
    const loaded = await Promise.all(
      chars.map(async (ch) => {
        const data = await strokeData(ch);
        return { ch, data, black: data ? await radicalStrokes(ch, data.strokes.length) : [] };
      }),
    );
    if (id !== run) return;
    drop();
    const cells = loaded.map(({ ch, data, black }, k) => {
      const style = { left: `${lefts[k]}px`, width: `${cell}px`, height: `${cell}px` };
      if (data) {
        const glyph = familyGlyph(data, cell, { inherited: black, label: ch, speed: strokeSpeed, outline: true, dot: true, number: true });
        glyphs.push(glyph);
        return h('div', { class: 'gz-pop-cell', style }, glyph.el);
      }
      // Not one of the 3,500 common characters: no stroke data, the character itself.
      return h(
        'div',
        { class: 'gz-pop-cell', style },
        h('span', { class: 'gz-pop-still kai', lang: 'zh', style: { fontSize: `${Math.round(cell * 0.7)}px` } }, ch),
        chars.length === 1 ? h('span', { class: 'gz-pop-note' }, 'No stroke order for this character') : null,
      );
    });
    el.replaceChildren(...cells);
    el.hidden = false;
    playAll();
  }

  // Every box writes its character, all starting together.
  function playAll() {
    return Promise.all(glyphs.map((glyph) => glyph.play()));
  }

  function replay() {
    playAll();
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
