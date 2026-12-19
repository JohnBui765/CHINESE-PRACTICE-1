// A character drawn in two colours in a 田字格 box, for the Families tab: the strokes it
// inherits from its parent in black (the theme's text colour), the new strokes in orange.
// grow() writes only the new strokes, in their order, over the inherited part already drawn;
// play() writes every stroke in the true stroke order. Plain SVG and the Web Animations API (no
// Hanzi Writer, so nothing is added to `document`, and a glyph is simply dropped when done).
import { svg } from './dom.js';
import { colours, gridLines } from './strokes.js';

const PAD = 0.08; // as the Hanzi Writer boxes of the word page
const LINE = 150; // the width of the pen along a stroke's centre line, in the data's 1024 units
let uid = 0;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function transform(size) {
  const p = size * PAD;
  const k = (size - 2 * p) / 1024;
  return `translate(${p} ${p}) scale(${k} ${-k}) translate(0 -900)`;
}

function lengthOf(points) {
  let len = 0;
  for (let k = 1; k < points.length; k++) len += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
  return len;
}

// data = { strokes, medians }; inherited = the stroke numbers drawn in black (all of them for a
// plain black character). speed: 1 as on the Families tab, 0.5 half as fast, 2 twice as fast
// (the Passages tab's speed bar).
export function familyGlyph(data, size, { inherited = [], label = '', grid = true, speed = 1 } = {}) {
  const old = new Set(inherited);
  const id = `fg${++uid}`;
  const tone = (i) => (old.has(i) ? 'fg-old' : 'fg-new');
  const paths = data.strokes.map((d, i) => svg('path', { d, class: tone(i) }));
  const layer = svg('g', { transform: transform(size) }, ...paths);
  const el = svg(
    'svg',
    { viewBox: `0 0 ${size} ${size}`, width: size, height: size, class: 'fg', role: 'img', 'aria-label': label },
    ...(grid ? gridLines(size, colours()) : []),
    layer,
  );
  let run = 0;
  let live = [];

  function stop() {
    run++;
    for (const a of live) a.cancel();
    live = [];
    for (const n of layer.querySelectorAll('.fg-anim')) n.remove();
    for (const p of paths) p.style.opacity = '';
  }

  // Writes the strokes of `order` one after the other; the others stay as they are.
  async function write(order) {
    stop();
    const mine = run;
    for (const i of order) paths[i].style.opacity = '0';
    for (const i of order) {
      if (mine !== run) return false;
      const points = data.medians[i];
      const len = Math.round(lengthOf(points) + LINE);
      const clip = svg('clipPath', { id: `${id}-${i}`, class: 'fg-anim' }, svg('path', { d: data.strokes[i] }));
      const line = svg('path', {
        d: `M${points.map(([x, y]) => `${x} ${y}`).join('L')}`,
        class: `fg-anim fg-line ${tone(i)}`,
        'clip-path': `url(#${id}-${i})`,
        'stroke-width': LINE,
        'stroke-dasharray': `${len} ${len}`,
        'stroke-dashoffset': len,
      });
      layer.append(clip, line);
      const anim = line.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: reducedMotion() ? 1 : (180 + len * 0.5) / speed, easing: 'ease-in-out', fill: 'forwards' });
      live.push(anim);
      try {
        await anim.finished;
      } catch {
        return false; // stopped
      }
      if (mine !== run) return false;
      paths[i].style.opacity = '';
      clip.remove();
      line.remove();
      live = live.filter((a) => a !== anim);
      await pause(80 / speed);
    }
    return mine === run;
  }

  const all = data.strokes.map((_, i) => i);
  return {
    el,
    grow: () => write(all.filter((i) => !old.has(i))),
    play: () => write(all),
    stop,
  };
}
