// The family (字族) of one part: the part at the top, then the HSK 1-6 characters built on it,
// simplest first (HSK 1, 2, 3, fewer strokes first), each in a 田字格 with the part it inherits
// in black and the new part in orange. A chain goes on below its character (元 → 完 → 院). Blue
// pinyin: the sound comes from the parent too (the owner's rule: it is the sound part AND the
// rhyme is kept). The common characters beyond HSK 6 are folded away at the end.
// It develops like the owner's reference video (a family map drawn by hand): the part is written,
// then, one after the other, the line of the tree reaches each character, the character is
// written (the inherited part quickly in black, then the new part in orange, with the green pen
// dot) and its pinyin and meaning appear. Rows further down develop as they scroll into view.
// A tap on a box writes that character again; a tap on its text opens its word page.
// Used by the Families tab (screens/family.js) and inside the word page (ui/word.js).
import { h, svg } from './dom.js';
import { button, badge } from './components.js';
import { icon } from './icons.js';
import { familyGlyph, reducedMotion } from './glyph.js';
import { speedControl, strokeSpeed } from './speed.js';
import { colours, gridLines } from './strokes.js';
import { speak } from './speech.js';
import * as store from '../data/store.js';
import { glyphData, strokeData } from '../data/strokes.js';
import { partsData } from '../data/parts.js';
import { hskDictionary } from '../data/hsk.js';
import { familyTree, keyGlyph, sameRhyme } from '../core/parts.js';
import { chineseChars } from '../core/extract.js';

const ROW_BOX = 64;
const HEAD_BOX = 112;
// The pens, as times the shared stroke speed (js/ui/speed.js): the rows 2.5 ×, the root 1.5 ×
// (at 1×: 2.5 and 1.5 times the reference video's pace, ui/glyph.js).
const ROW_SPEED = 2.5;
const HEAD_SPEED = 1.5;
const rowSpeed = () => strokeSpeed() * ROW_SPEED;
const headSpeed = () => strokeSpeed() * HEAD_SPEED;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function say(text) {
  const s = store.settings();
  speak(text, { rate: s.speechRate, voiceURI: s.voiceURI });
}

// The characters of the owner's lists (for the "In your lists" badge).
async function listChars() {
  const out = new Set();
  try {
    for (const list of await store.getLists()) for (const e of list.entries || []) for (const ch of chineseChars(e.word || '')) out.add(ch);
  } catch {
    /* no database: no badges */
  }
  return out;
}

// What the word page of a character of a family shows: the owner's own entry when the character
// is in a list (with its progress), else the HSK word, else a plain look-up entry with the
// family data's reading and meaning (no progress: it is not practised).
export async function entryForChar(char) {
  try {
    for (const list of await store.getLists()) {
      const entries = list.entries || [];
      const entry = entries.find((e) => e.word === char);
      if (entry) return { entry, entries };
    }
  } catch {
    /* no database */
  }
  const [dict, data] = await Promise.all([hskDictionary(), partsData()]);
  const hsk = (dict.byWord.get(char) || [])[0];
  if (hsk) return { entry: hsk, entries: [] };
  const rec = data.chars.get(char);
  return { entry: { id: `zi:${char}`, word: char, pinyin: rec?.pinyin || '', meaning: rec?.gloss || '', depth: 0, lookup: true }, entries: [] };
}

// An empty 田字格 until the character's strokes are loaded.
function emptyBox(size, ch) {
  return svg('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, class: 'fg fg-empty', role: 'img', 'aria-label': ch }, ...gridLines(size, colours()));
}

// What a family's root is called: a side part by its names, a character by its reading.
export function familyTitle(data, key) {
  const r = data.byKey.get(key);
  if (r) return `${r.form} ${r.zh}`;
  return `${keyGlyph(key)} family`;
}

// key: a family key (a character, a side form, 阝L / 阝R). onOpenChar(char): open its word page.
// Resolves with { el, start(), stop(), destroy() }.
export async function familyView(key, { onOpenChar } = {}) {
  const [data, mine] = await Promise.all([partsData(), listChars()]);
  const radical = data.byKey.get(key) || null;
  const rootRec = data.chars.get(key) || null;
  const tree = familyTree(data.chars, data.index, key);
  const checked = data.maps.includes(key);
  const glyph = keyGlyph(key);
  let alive = true;
  let cascadeRun = 0;
  const rows = []; // { node, el, host, glyph, ready, state: 'pending' | 'growing' | 'done', visible, develops }
  const motion = !reducedMotion();

  /* ---------- the root ---------- */

  const headBox = h('div', { class: 'fm-head-box' }, emptyBox(HEAD_BOX, glyph));
  let headGlyph = null;
  const headReady = glyphData(glyph).then((d) => {
    if (!d || !alive) return null;
    headGlyph = familyGlyph(d, HEAD_BOX, { inherited: d.strokes.map((_, i) => i), label: glyph, dot: true, number: true, speed: headSpeed });
    headBox.replaceChildren(headGlyph.el);
    return headGlyph;
  });
  headBox.addEventListener('click', () => headGlyph?.play());

  const kids = tree.children.length;
  const countText = `${kids} ${kids === 1 ? 'character' : 'characters'} in HSK 1–6${tree.beyond.length ? ` · ${tree.beyond.length} more beyond` : ''}`;
  const headText = radical
    ? h(
        'div',
        { class: 'fm-head-text' },
        h('div', { class: 'fm-head-name' }, h('span', { class: 'kai', lang: 'zh' }, radical.zh), h('span', { class: 'fm-head-py', lang: 'zh-Latn' }, radical.zhPinyin)),
        h('div', { class: 'fm-head-mean' }, `${radical.english} · radical ${radical.kangxi}`),
        h('div', { class: 'fm-head-vi', lang: 'vi' }, radical.vietnamese),
        h('div', { class: 'fm-head-count' }, countText),
      )
    : h(
        'div',
        { class: 'fm-head-text' },
        h('div', { class: 'fm-head-name' }, h('span', { class: 'fm-head-py', lang: 'zh-Latn' }, rootRec?.pinyin || ''), rootRec?.level ? badge(`HSK ${rootRec.level}`) : null),
        rootRec?.gloss ? h('div', { class: 'fm-head-mean' }, rootRec.gloss) : null,
        h('div', { class: 'fm-head-count' }, countText),
      );
  const controls = h(
    'div',
    { class: 'fm-controls' },
    button({ label: 'Play', icon: 'play', variant: 'tinted', size: 'small', onTap: () => (motion ? cascade() : headGlyph?.play()) }),
    radical ? null : button({ label: 'Hear it', icon: 'speaker', variant: 'plain', size: 'small', onTap: () => say(glyph) }),
    motion ? speedControl() : null,
  );
  const head = h('div', { class: 'fm-head' }, headBox, headText);

  /* ---------- the characters ---------- */

  // The small grey line under a character: how it uses its parent.
  function roleLine(node, parent, parentPinyin) {
    if (radical) {
      // In a side part's family, the useful thing is the character's own sound part.
      const rec = data.chars.get(node.char);
      const sp = rec.parts.find((p) => p.key !== key && (p.role === 's' || p.role === 'b') && data.chars.has(p.part));
      if (!sp) return null;
      const spy = data.chars.get(sp.part).pinyin;
      return sameRhyme(spy, node.pinyin) ? `Sound from ${sp.part} ${spy}` : `Sound part ${sp.part} · ${spy} → ${node.pinyin}`;
    }
    if (node.role === 'm') return `Meaning from ${parent}`;
    if (node.role === 's') return node.blue ? `Sound from ${parent}` : `Sound part ${parent} · ${parentPinyin} → ${node.pinyin}`;
    if (node.role === 'b') return node.blue ? `Meaning and sound from ${parent}` : `Meaning from ${parent}; sound part · ${parentPinyin} → ${node.pinyin}`;
    return null;
  }

  // develops: a row of the tree (it starts empty and develops); the rows beyond HSK 6, opened
  // later, are drawn at once.
  function rowEl(node, depth, parent, parentPinyin, develops = false) {
    const host = h('button', { type: 'button', class: 'fm-box', 'aria-label': `${node.char}: write it again` }, emptyBox(ROW_BOX, node.char));
    const row = { node, host, glyph: null, ready: null, state: develops && motion ? 'pending' : 'done', visible: false, develops, depth };
    row.load = () => {
      if (!row.ready) {
        row.ready = strokeData(node.char).then((d) => {
          if (!d || !alive) return null;
          row.glyph = familyGlyph(d, ROW_BOX, { inherited: node.inherited, label: node.char, dot: true, speed: rowSpeed });
          if (row.state === 'pending') row.glyph.clear();
          host.replaceChildren(row.glyph.el);
          return row.glyph;
        });
      }
      return row.ready;
    };
    host.addEventListener('click', async () => {
      if (row.state === 'pending') finish(row);
      (await row.load())?.develop();
    });
    rows.push(row);
    const role = roleLine(node, parent, parentPinyin);
    const text = h(
      'button',
      { type: 'button', class: 'fm-text', 'aria-label': `${node.char} ${node.pinyin}, ${node.gloss}: open its word page`, onClick: () => onOpenChar && onOpenChar(node.char) },
      h(
        'span',
        { class: 'fm-line' },
        h('span', { class: ['fm-py', node.blue && 'blue'], lang: 'zh-Latn' }, node.pinyin),
        h('span', { class: 'fm-gloss' }, node.gloss),
      ),
      h(
        'span',
        { class: 'fm-line fm-meta' },
        node.level ? badge(`HSK ${node.level}`) : null,
        mine.has(node.char) ? badge('In your lists', 'green') : null,
        role ? h('span', { class: 'fm-role' }, role) : null,
      ),
      h('span', { class: 'row-chevron' }, icon('chevronRight')),
    );
    const el = h('div', { class: ['fm-row', `fm-d${Math.min(depth, 3)}`, develops && 'fm-branch', row.state === 'pending' && 'fm-pending'], dataset: { char: node.char } }, host, text);
    row.el = el;
    const kidsEls = node.children.map((k) => rowEl(k, depth + 1, node.char, node.pinyin, develops));
    return [el, ...kidsEls.flat()];
  }

  const rootPinyin = rootRec ? rootRec.pinyin : '';
  // The trunk: the line of the tree, drawn down to the newest character as the tree develops.
  const trunk = h('div', { class: 'fm-trunk', 'aria-hidden': 'true' });
  const treeEl = h('div', { class: ['fm-tree', 'fm-main', kids && 'fm-has-trunk'] }, trunk, tree.children.map((n) => rowEl(n, 1, glyph, rootPinyin, true)).flat());
  const treeRows = rows.slice();

  let beyondEl = null;
  if (tree.beyond.length) {
    const list = h('div', { class: 'fm-tree fm-beyond-list', hidden: true });
    const toggle = h(
      'button',
      {
        type: 'button',
        class: 'fm-beyond-toggle',
        'aria-expanded': 'false',
        onClick: () => {
          const open = list.hidden;
          list.hidden = !open;
          toggle.setAttribute('aria-expanded', String(open));
          toggle.classList.toggle('open', open);
          if (open && !list.childElementCount) {
            list.append(...tree.beyond.map((n) => rowEl(n, 1, glyph, rootPinyin)).flat());
            for (const r of rows) if (list.contains(r.host)) observer?.observe(r.host);
          }
        },
      },
      h('span', null, `More common characters · beyond HSK 6 (${tree.beyond.length})`),
      icon('chevronDown'),
    );
    beyondEl = h('div', { class: 'fm-beyond' }, toggle, list);
  }

  const legend = h(
    'p',
    { class: 'fm-note' },
    radical ? `Black: ${radical.form}. Orange: what is added.` : `Black: the part from ${glyph}. Orange: what is added. Blue pinyin: the sound comes from ${glyph} too.`,
    ' Tap a box to write it again; tap a word to open it.',
  );
  const source = h(
    'p',
    { class: 'fm-note' },
    checked
      ? 'Your map: its links are the ones you checked. Characters added to it come from the animCJK and Make Me a Hanzi data and are not yet checked by a person.'
      : 'Worked out from the animCJK and Make Me a Hanzi data (their etymology and the parts of the modern characters); not yet checked by a person.',
  );
  const empty = kids ? null : h('p', { class: 'fm-empty' }, 'No HSK 1–6 character is built on this part.');
  const el = h('div', { class: 'fm' }, head, controls, empty, treeEl, beyondEl, legend, source);

  /* ---------- developing ---------- */

  // The trunk reaches down to the middle of the last first-level row up to row index `upto`.
  let trunkTo = -1;
  function reach(upto) {
    if (upto <= trunkTo) return;
    trunkTo = upto;
    redraw();
  }
  function redraw() {
    if (trunkTo < 0) {
      trunk.style.height = '0px';
      return;
    }
    for (let k = trunkTo; k >= 0; k--) {
      const r = treeRows[k];
      if (r.depth !== 1) continue;
      trunk.style.height = `${r.el.offsetTop + r.el.offsetHeight / 2}px`;
      return;
    }
  }

  // A row shown whole at once (it was passed by, or tapped before its turn).
  function finish(r) {
    r.state = 'done';
    r.el.classList.remove('fm-pending');
    r.glyph?.stop();
    reach(treeRows.indexOf(r));
  }

  let queue = [];
  let pumping = false;
  let started = false;
  let headDone = Promise.resolve();

  function enqueue(r) {
    if (r.state !== 'pending' || queue.includes(r)) return;
    queue.push(r);
    queue.sort((a, b) => treeRows.indexOf(a) - treeRows.indexOf(b));
    pump();
  }

  // One row after the other: the line reaches it, its character is written, its text appears.
  // A row that has left the screen before its turn is shown whole.
  async function pump() {
    if (pumping || !started) return;
    pumping = true;
    const run = cascadeRun;
    await headDone;
    while (queue.length && alive && run === cascadeRun) {
      const r = queue.shift();
      if (r.state !== 'pending') continue;
      if (!r.visible) {
        finish(r);
        continue;
      }
      r.state = 'growing';
      reach(treeRows.indexOf(r));
      r.el.classList.add('fm-reached');
      await pause(220);
      const g = await r.load();
      if (g && r.state === 'growing') await g.develop();
      if (r.state === 'growing') {
        r.state = 'done';
        r.el.classList.remove('fm-pending');
      }
      await pause(120 / strokeSpeed());
    }
    pumping = false;
    if (queue.length && alive && run !== cascadeRun) pump();
  }

  // The whole tree again: the part is written, then the rows develop from the top.
  function cascade({ again = true } = {}) {
    started = true;
    cascadeRun++;
    queue = [];
    if (again) {
      trunkTo = -1;
      trunk.style.height = '0px';
      for (const r of treeRows) {
        r.state = 'pending';
        r.el.classList.add('fm-pending');
        r.el.classList.remove('fm-reached');
        r.glyph?.clear();
      }
    }
    headDone = headReady.then((g) => (g && alive ? g.play() : null));
    for (const r of treeRows) if (r.visible) enqueue(r);
    pump();
  }

  // Show everything whole and stop moving.
  function settle() {
    cascadeRun++;
    queue = [];
    headGlyph?.stop();
    for (const r of rows) r.glyph?.stop();
    for (const r of treeRows) if (r.state !== 'done') finish(r);
  }

  // Each box loads its strokes when it comes near the screen.
  const observer =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((seen) => {
          for (const s of seen) {
            if (!s.isIntersecting) continue;
            observer.unobserve(s.target);
            rows.find((r) => r.host === s.target)?.load();
          }
        }, { rootMargin: '200px 0px' })
      : null;
  // A row of the tree develops when it is on the screen (in turn, see pump()).
  const sight =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((seen) => {
          for (const s of seen) {
            const r = treeRows.find((x) => x.el === s.target);
            if (!r) continue;
            r.visible = s.isIntersecting;
            if (r.visible) enqueue(r);
          }
        })
      : null;
  for (const r of rows) {
    if (observer) observer.observe(r.host);
    else r.load();
  }
  for (const r of treeRows) {
    if (sight) sight.observe(r.el);
    else if (r.state === 'pending') finish(r);
  }
  // The trunk follows the rows when they change height (the phone turned, the text wrapped).
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => redraw()) : null;
  resize?.observe(treeEl);


  return {
    el,
    start: () => {
      if (!motion) return reach(treeRows.length - 1);
      cascade({ again: false });
    },
    stop: settle,
    destroy: () => {
      settle();
      alive = false;
      observer?.disconnect();
      sight?.disconnect();
      resize?.disconnect();
    },
  };
}
