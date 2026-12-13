// The family (字族) of one part: the part at the top, then the HSK 1-3 characters built on it,
// simplest first (HSK 1, 2, 3, fewer strokes first), each in a 田字格 with the part it inherits
// in black and the new part in orange. A chain goes on below its character (元 → 完 → 院). Blue
// pinyin: the sound comes from the parent too (the owner's rule: it is the sound part AND the
// rhyme is kept). The common characters beyond HSK 3 are folded away at the end.
// When it opens, the part is written, then the first characters grow from it one after the
// other. A tap on a box grows that character again; a tap on its text opens its word page.
// Used by the Families tab (screens/family.js) and inside the word page (ui/word.js).
import { h, svg } from './dom.js';
import { button, badge } from './components.js';
import { icon } from './icons.js';
import { familyGlyph, reducedMotion } from './glyph.js';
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
const CASCADE = 6; // how many characters grow, one after the other, when the page opens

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
  const rows = []; // { node, host, ready: Promise<glyph | null> }

  /* ---------- the root ---------- */

  const headBox = h('div', { class: 'fm-head-box' }, emptyBox(HEAD_BOX, glyph));
  let headGlyph = null;
  const headReady = glyphData(glyph).then((d) => {
    if (!d || !alive) return null;
    headGlyph = familyGlyph(d, HEAD_BOX, { inherited: d.strokes.map((_, i) => i), label: glyph });
    headBox.replaceChildren(headGlyph.el);
    return headGlyph;
  });
  headBox.addEventListener('click', () => headGlyph?.play());

  const kids = tree.children.length;
  const countText = `${kids} ${kids === 1 ? 'character' : 'characters'} in HSK 1–3${tree.beyond.length ? ` · ${tree.beyond.length} more beyond` : ''}`;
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
    button({ label: 'Play', icon: 'play', variant: 'tinted', size: 'small', onTap: () => cascade() }),
    radical ? null : button({ label: 'Hear it', icon: 'speaker', variant: 'plain', size: 'small', onTap: () => say(glyph) }),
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

  function rowEl(node, depth, parent, parentPinyin) {
    const host = h('button', { type: 'button', class: 'fm-box', 'aria-label': `${node.char}: write what is added to ${parent}` }, emptyBox(ROW_BOX, node.char));
    const row = { node, host, glyph: null, ready: null };
    row.load = () => {
      if (!row.ready) {
        row.ready = strokeData(node.char).then((d) => {
          if (!d || !alive) return null;
          row.glyph = familyGlyph(d, ROW_BOX, { inherited: node.inherited, label: node.char });
          host.replaceChildren(row.glyph.el);
          return row.glyph;
        });
      }
      return row.ready;
    };
    host.addEventListener('click', async () => {
      cascadeRun++;
      (await row.load())?.grow();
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
    const el = h('div', { class: ['fm-row', `fm-d${Math.min(depth, 3)}`], dataset: { char: node.char } }, host, text);
    const kidsEls = node.children.map((k) => rowEl(k, depth + 1, node.char, node.pinyin));
    return [el, ...kidsEls.flat()];
  }

  const rootPinyin = rootRec ? rootRec.pinyin : '';
  const treeEl = h('div', { class: 'fm-tree' }, tree.children.map((n) => rowEl(n, 1, glyph, rootPinyin)).flat());
  const firstRows = rows.slice(0, CASCADE);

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
      h('span', null, `More common characters · beyond HSK 3 (${tree.beyond.length})`),
      icon('chevronDown'),
    );
    beyondEl = h('div', { class: 'fm-beyond' }, toggle, list);
  }

  const legend = h(
    'p',
    { class: 'fm-note' },
    radical ? `Black: ${radical.form}. Orange: what is added.` : `Black: the part from ${glyph}. Orange: what is added. Blue pinyin: the sound comes from ${glyph} too.`,
    ' Tap a box to write what is added; tap a word to open it.',
  );
  const source = h(
    'p',
    { class: 'fm-note' },
    checked
      ? 'Your map: its links are the ones you checked. Characters added to it come from the animCJK and Make Me a Hanzi data and are not yet checked by a person.'
      : 'Worked out from the animCJK and Make Me a Hanzi data (their etymology and the parts of the modern characters); not yet checked by a person.',
  );
  const empty = kids ? null : h('p', { class: 'fm-empty' }, 'No HSK 1–3 character is built on this part.');
  const el = h('div', { class: 'fm' }, head, controls, empty, treeEl, beyondEl, legend, source);

  // Each box draws itself when it scrolls into view.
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
  for (const r of rows) {
    if (observer) observer.observe(r.host);
    else r.load();
  }

  // The part is written, then the first characters grow from it, one after the other.
  async function cascade() {
    const run = ++cascadeRun;
    for (const r of rows) r.glyph?.stop();
    const g = await headReady;
    if (!g || run !== cascadeRun || !alive) return;
    await g.play();
    for (const r of firstRows) {
      if (run !== cascadeRun || !alive) return;
      const rg = await r.load();
      if (rg) await rg.grow();
    }
  }

  return {
    el,
    start: () => {
      if (reducedMotion()) return;
      cascade();
    },
    stop: () => {
      cascadeRun++;
      headGlyph?.stop();
      for (const r of rows) r.glyph?.stop();
    },
    destroy: () => {
      alive = false;
      cascadeRun++;
      observer?.disconnect();
      headGlyph?.stop();
      for (const r of rows) r.glyph?.stop();
    },
  };
}
