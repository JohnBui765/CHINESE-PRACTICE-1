// Pieces of the Basics screens (screens/basics*.js): a still glyph with some strokes orange (the
// quiz's options), the small layout diagrams of lesson 4, a lesson example written by the stroke
// player, and saying a Chinese text with the Settings voice.
import { h, svg } from './dom.js';
import { colours, gridLines } from './strokes.js';
import { familyGlyph, reducedMotion } from './glyph.js';
import { strokeSpeed } from './speed.js';
import { speak } from './speech.js';
import * as store from '../data/store.js';
import { exampleInherited, exampleCaption } from '../core/basics.js';

const PAD = 0.08;

function transform(size) {
  const p = size * PAD;
  const k = (size - 2 * p) / 1024;
  return `translate(${p} ${p}) scale(${k} ${-k}) translate(0 -900)`;
}

export function say(text) {
  if (!text) return;
  const s = store.settings();
  speak(text, { rate: s.speechRate, voiceURI: s.voiceURI });
}

// A character drawn at once, no animation: strokes 0..upto-1 black (all of them without upto),
// the strokes of `orange` orange, the rest left out (or faint with `outline`).
export function staticGlyph(data, size, { orange = [], upto = null, outline = false, label = '', grid = true } = {}) {
  const n = data.strokes.length;
  const shown = (i) => upto == null || i < upto;
  const paths = [];
  data.strokes.forEach((d, i) => {
    if (orange.includes(i)) paths.push(svg('path', { d, class: 'fg-new' }));
    else if (shown(i)) paths.push(svg('path', { d, class: 'fg-old' }));
  });
  const ghost = outline ? svg('g', { class: 'fg-outline' }, ...data.strokes.map((d, i) => (shown(i) || orange.includes(i) ? null : svg('path', { d }))).filter(Boolean)) : null;
  return svg(
    'svg',
    { viewBox: `0 0 ${size} ${size}`, width: size, height: size, class: 'fg', role: 'img', 'aria-label': label || `${n} strokes` },
    ...(grid ? gridLines(size, colours()) : []),
    svg('g', { transform: transform(size) }, ...(ghost ? [ghost] : []), ...paths),
  );
}

// An empty 田字格 (while the data loads, or when there is none).
export function emptyGlyph(size, text = '') {
  return svg(
    'svg',
    { viewBox: `0 0 ${size} ${size}`, width: size, height: size, class: 'fg fg-empty', role: 'img', 'aria-label': text },
    ...gridLines(size, colours()),
    text ? svg('text', { x: size / 2, y: size * 0.66, 'text-anchor': 'middle', 'font-size': size * 0.55, class: 'bs-fallback' }, text) : null,
  );
}

// The layouts of lesson 4 as small diagrams: rectangles in a unit box, the first part tinted
// accent (a), the other parts orange (b).
const LAYOUTS = {
  ONE: [['a', 0, 0, 1, 1]],
  LR: [['a', 0, 0, 0.42, 1], ['b', 0.48, 0, 0.52, 1]],
  LMR: [['a', 0, 0, 0.3, 1], ['b', 0.35, 0, 0.3, 1], ['a', 0.7, 0, 0.3, 1]],
  TB: [['a', 0, 0, 1, 0.44], ['b', 0, 0.5, 1, 0.5]],
  TMB: [['a', 0, 0, 1, 0.3], ['b', 0, 0.35, 1, 0.3], ['a', 0, 0.7, 1, 0.3]],
  TL: [['frame', 'M0 0H1V0.3H0.3V1H0Z'], ['b', 0.36, 0.36, 0.64, 0.64]],
  FULL: [['frame', 'M0 0H1V1H0Z M0.22 0.22V0.78H0.78V0.22Z'], ['b', 0.28, 0.28, 0.44, 0.44]],
  TRI: [['a', 0.27, 0, 0.46, 0.44], ['b', 0, 0.52, 0.46, 0.48], ['b', 0.54, 0.52, 0.46, 0.48]],
};

export function layoutIcon(code, size = 40) {
  const spec = LAYOUTS[code];
  if (!spec) return null;
  const k = size;
  return svg(
    'svg',
    { viewBox: `-2 -2 ${k + 4} ${k + 4}`, width: size, height: size, class: 'bs-layout', 'aria-hidden': 'true' },
    ...spec.map(([cls, ...r]) =>
      cls === 'frame'
        ? svg('path', { d: r[0].replace(/[\d.]+/g, (n) => String(Number(n) * k)), class: 'bs-la', 'fill-rule': 'evenodd' })
        : svg('rect', { x: r[0] * k, y: r[1] * k, width: r[2] * k, height: r[3] * k, rx: 3, class: cls === 'a' ? 'bs-la' : 'bs-lb' }),
    ),
  );
}

// A lesson example: the character in a 田字格, written by the stroke player at the shared
// stroke speed, with its caption. Tap the box: written again. Tap the caption: the word page.
// data: { strokes, medians } or null; rec: its parts record (or null).
export function exampleBox(ex, data, rec, size, { onOpen } = {}) {
  if (!data) {
    return { el: h('div', { class: 'bs-ex' }, emptyGlyph(size, ex.c), h('div', { class: 'bs-ex-cap' }, exampleCaption(ex, rec))), play: async () => true, stop() {} };
  }
  const glyph = familyGlyph(data, size, {
    inherited: exampleInherited(ex, rec, data.strokes.length),
    label: ex.c,
    outline: true,
    dot: true,
    number: true,
    speed: strokeSpeed,
  });
  const box = h('button', { type: 'button', class: 'bs-ex-box', 'aria-label': `Write ${ex.c} again`, onClick: () => glyph.play() }, glyph.el);
  const cap = h(
    'button',
    { type: 'button', class: 'bs-ex-cap', 'aria-label': `Open ${ex.c}`, onClick: () => (onOpen ? onOpen(ex.c) : say(ex.c)) },
    h('span', { class: 'bs-ex-char kai', lang: 'zh' }, ex.c),
    h('span', { class: 'bs-ex-sub' }, exampleCaption(ex, rec)),
  );
  return { el: h('div', { class: 'bs-ex' }, box, cap), play: () => (reducedMotion() ? Promise.resolve(true) : glyph.play()), stop: () => glyph.stop() };
}

// The line under a heading: 结构 jiégòu · cấu trúc (a tap on the Chinese says it).
export function termLine(item) {
  if (!item.zh) return null;
  return h(
    'div',
    { class: 'bs-term' },
    h('button', { type: 'button', class: 'bs-term-zh kai', lang: 'zh', 'aria-label': `Say ${item.zh}`, onClick: () => say(item.zh.replace(/[·\s]/g, '')) }, item.zh),
    item.py ? h('span', { class: 'bs-term-py', lang: 'zh-Latn' }, item.py) : null,
    item.vi ? h('span', { class: 'bs-term-vi', lang: 'vi' }, item.vi) : null,
  );
}

// The lessons and the stroke-name table (data/basics/), each fetched once.
let lessonsPromise = null;
let strokesPromise = null;
const getJson = (url) =>
  fetch(url)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);

export function basicsLessons() {
  if (!lessonsPromise) lessonsPromise = getJson('data/basics/lessons.json').then((d) => d || { lessons: [], pairs: [] });
  return lessonsPromise;
}

export function basicsStrokes() {
  if (!strokesPromise) strokesPromise = getJson('data/basics/strokes.json').then((d) => d || { classes: [], strokes: [] });
  return strokesPromise;
}

export function basicsProgress() {
  return store.settings().basics;
}
