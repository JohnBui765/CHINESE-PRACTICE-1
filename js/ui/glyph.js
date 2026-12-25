// The app's stroke player: a character drawn from its stroke data in a 田字格 box, in two
// colours: the strokes in `inherited` black (the theme's text colour), the others orange. On the
// Families tab black is what a character inherits from its parent; on the word page and the
// Passages pop-up black is the radical (部首).
// Each stroke is written the way the owner's reference video writes it (2026-12-21): the whole
// character faint grey underneath (`outline`), a green dot at the pen's tip (`dot`: the video's
// size and green, about 95% solid with a soft edge and a faint shadow, drawn with gradients, not
// a blur filter, which would be slow to redraw on an iPhone XS; it fades in as a stroke starts
// and out as it ends, like a pen lifted between strokes), the stroke's
// number in green in the top-left corner (`number`), and a pen that starts slowly, speeds up in
// the middle of the stroke and slows to a stop at its end (about 1 s for a short stroke, 1.6 s
// for a long one at speed 1).
// Plain SVG moved with requestAnimationFrame (no Hanzi Writer, so nothing is added to
// `document`, and a glyph is simply dropped when done).
import { svg } from './dom.js';
import { colours, gridLines } from './strokes.js';

const PAD = 0.08; // as the Hanzi Writer boxes of the writing practice
const LINE = 150; // the width of the pen along a stroke's centre line, in the data's 1024 units
const EXTEND = 60; // the pen line goes this far past both ends of the centre line (the stroke's ends)
const DOT = 56; // the dot's radius, in the data's units (the video's dot: about 1/10 of the box wide)
const FADE = 120; // ms the dot takes to fade in at a stroke's start and out after its end (at speed 1)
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

// The pen's pace (pure, tested): how long a stroke of `len` units takes at speed 1, and where the
// pen is after a share `t` (0..1) of that time. Measured on the reference video: 420 units took
// 1.0 s, 750 units 1.6 s; the speed rises and falls like a sine (slow, fast, slow).
export const strokeMs = (len) => 240 + len * 1.8;
export const pace = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : (1 - Math.cos(Math.PI * t)) / 2);

export function lengthOf(points) {
  let len = 0;
  for (let k = 1; k < points.length; k++) len += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
  return len;
}

// The point `d` units along a polyline (clamped to its ends).
export function pointAt(points, d) {
  if (points.length === 1 || d <= 0) return points[0];
  for (let k = 1; k < points.length; k++) {
    const [x0, y0] = points[k - 1];
    const [x1, y1] = points[k];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    if (d <= seg) return seg ? [x0 + ((x1 - x0) * d) / seg, y0 + ((y1 - y0) * d) / seg] : [x1, y1];
    d -= seg;
  }
  return points[points.length - 1];
}

// The centre line made EXTEND units longer at both ends, so the pen covers the stroke's ends.
function extended(points) {
  if (points.length < 2) return points;
  const out = points.map((p) => [...p]);
  const stretch = (a, b) => {
    const len = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    return [a[0] + ((a[0] - b[0]) * EXTEND) / len, a[1] + ((a[1] - b[1]) * EXTEND) / len];
  };
  out[0] = stretch(points[0], points[1]);
  out[out.length - 1] = stretch(points[points.length - 1], points[points.length - 2]);
  return out;
}

// data = { strokes, medians }; inherited = the stroke numbers drawn in black (all of them for a
// plain black character). speed: 1 = the reference video's pace, 2 = twice as fast; or a
// function that returns it (read at every stroke, so the shared stroke speed applies at once).
// outline: the faint whole character underneath; dot: the green pen tip; number: the stroke's
// number in the corner.
export function familyGlyph(data, size, { inherited = [], label = '', grid = true, speed = 1, outline = false, dot = false, number = false } = {}) {
  const old = new Set(inherited);
  const id = `fg${++uid}`;
  const tone = (i) => (old.has(i) ? 'fg-old' : 'fg-new');
  const ghost = outline ? svg('g', { class: 'fg-outline' }, ...data.strokes.map((d) => svg('path', { d }))) : null;
  const paths = data.strokes.map((d, i) => svg('path', { d, class: tone(i) }));
  // The dot: a soft grey shadow under a green disc whose last 14% fades out (radial gradients,
  // ids unique to this glyph). Moved with `transform`, faded with `opacity`.
  const pen = dot
    ? svg(
        'g',
        { class: 'fg-pen', style: 'opacity:0' },
        svg(
          'defs',
          {},
          svg('radialGradient', { id: `${id}-dot` }, svg('stop', { offset: '0.82', class: 'fg-dot-core' }), svg('stop', { offset: '1', class: 'fg-dot-edge' })),
          svg('radialGradient', { id: `${id}-shade` }, svg('stop', { offset: '0.6', class: 'fg-shade-core' }), svg('stop', { offset: '1', class: 'fg-shade-edge' })),
        ),
        svg('circle', { r: DOT * 1.3, cx: 0, cy: -DOT * 0.12, fill: `url(#${id}-shade)` }),
        svg('circle', { r: DOT, cx: 0, cy: 0, fill: `url(#${id}-dot)` }),
      )
    : null;
  let penAnim = null; // the fade-out after a stroke
  const layer = svg('g', { transform: transform(size) }, ...(ghost ? [ghost] : []), ...paths);
  const penLayer = svg('g', { transform: transform(size) }, ...(pen ? [pen] : []));
  const fontSize = Math.max(10, Math.round(size * 0.075));
  const numEl = number ? svg('text', { x: Math.max(5, size * 0.05), y: Math.max(5, size * 0.05) + fontSize * 0.8, class: 'fg-num', 'font-size': fontSize }) : null;
  const el = svg(
    'svg',
    { viewBox: `0 0 ${size} ${size}`, width: size, height: size, class: 'fg', role: 'img', 'aria-label': label },
    ...(grid ? gridLines(size, colours()) : []),
    layer,
    penLayer,
    ...(numEl ? [numEl] : []),
  );
  let run = 0;
  let frame = 0;
  let rate = speed;
  const rateNow = () => (typeof rate === 'function' ? rate() : rate);
  let cancelStroke = null; // ends the stroke being written (its promise resolves false)

  const setNumber = (n) => {
    if (numEl) numEl.textContent = n ? String(n) : '';
  };
  const hidePen = () => {
    if (!pen) return;
    penAnim?.cancel();
    penAnim = null;
    pen.style.opacity = '0';
  };
  // After a stroke the dot fades out over the pause before the next one.
  const fadePen = (ms) => {
    if (!pen || typeof pen.animate !== 'function') return hidePen();
    penAnim = pen.animate([{ opacity: pen.style.opacity || '1' }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
  };

  function stop() {
    run++;
    cancelAnimationFrame(frame);
    cancelStroke?.();
    cancelStroke = null;
    for (const n of layer.querySelectorAll('.fg-anim')) n.remove();
    for (const p of paths) p.style.opacity = '';
    hidePen();
  }

  // One stroke, from nothing to whole; resolves false when stopped.
  function drawStroke(i, mine, speedNow) {
    const points = data.medians[i];
    const mlen = lengthOf(points);
    const ext = extended(points);
    const elen = mlen + 2 * EXTEND;
    const clip = svg('clipPath', { id: `${id}-${i}`, class: 'fg-anim' }, svg('path', { d: data.strokes[i] }));
    const line = svg('path', {
      d: `M${ext.map(([x, y]) => `${x} ${y}`).join('L')}`,
      class: `fg-anim fg-line ${tone(i)}`,
      'clip-path': `url(#${id}-${i})`,
      'stroke-width': LINE,
      'stroke-linecap': 'butt',
      'stroke-dasharray': `${elen} ${elen + 10}`,
      'stroke-dashoffset': elen,
    });
    layer.append(clip, line);
    setNumber(i + 1);
    const ms = strokeMs(mlen) / speedNow;
    const fadeIn = FADE / speedNow;
    if (pen) {
      penAnim?.cancel();
      penAnim = null;
    }
    return new Promise((resolve) => {
      cancelStroke = () => resolve(false);
      const start = performance.now();
      const step = (now) => {
        if (mine !== run) return resolve(false);
        const p = pace((now - start) / ms);
        line.setAttribute('stroke-dashoffset', String(elen * (1 - p)));
        if (pen) {
          const [x, y] = pointAt(points, p * mlen);
          pen.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
          pen.style.opacity = String(Math.min(1, (now - start) / fadeIn));
        }
        if (p < 1) frame = requestAnimationFrame(step);
        else {
          cancelStroke = null;
          paths[i].style.opacity = '';
          clip.remove();
          line.remove();
          resolve(true);
        }
      };
      frame = requestAnimationFrame(step);
    });
  }

  // Writes the strokes of `order` one after the other; the strokes of `hidden` start hidden, the
  // others stay as they are. fastOf(i): how many times faster stroke i goes.
  async function write(order, { fastOf = () => 1, hidden = order } = {}) {
    stop();
    const mine = run;
    if (reducedMotion()) {
      setNumber(order.length ? order[order.length - 1] + 1 : 0);
      return true;
    }
    for (const i of hidden) paths[i].style.opacity = '0';
    for (const i of order) {
      if (mine !== run) return false;
      if (!(await drawStroke(i, mine, rateNow() * fastOf(i)))) return false;
      fadePen(FADE / rateNow());
      await pause(FADE / rateNow());
    }
    if (mine !== run) return false;
    hidePen();
    return true;
  }

  const all = data.strokes.map((_, i) => i);
  return {
    el,
    // The new strokes only, over the inherited part already drawn.
    grow: () => write(all.filter((i) => !old.has(i))),
    // Every stroke in the true stroke order, from an empty box.
    play: () => write(all),
    // From an empty box: the inherited strokes three times as fast, then the new ones.
    develop: () => write(all, { fastOf: (i) => (old.has(i) ? 3 : 1) }),
    // Stroke i alone; the strokes before it shown, the ones after it hidden.
    stroke: (i) => write([i], { hidden: all.filter((k) => k >= i) }),
    // An empty box (the faint outline stays).
    clear() {
      stop();
      for (const p of paths) p.style.opacity = '0';
      setNumber(0);
    },
    setSpeed(s) {
      rate = s;
    },
    stop,
  };
}
