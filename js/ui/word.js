// The word page: a sheet that shows how to write a word straight away. Its characters are drawn
// stroke by stroke in 田字格 boxes, one after the other, by the app's stroke player (ui/glyph.js:
// the radical black, the rest orange, a faint outline, a green pen dot and the stroke's number, a
// pen that eases in and out); tapping a box draws that character again and shows its numbered
// stroke diagram. Under it: Write it, then the pinyin, meaning,
// example sentence, the HSK dictionary's sentences (all of them for an HSK word: three in HSK 1-3,
// one in HSK 4-6; for a word of the owner's lists, those of the same word and reading in
// HSK 1-6), the characters listed under the word and the progress (not for an HSK word: it is not practised). "Write it" turns the same
// sheet into the writing practice (ui/drill.js).
// Opened from a list's rows, the Lists search, the pencil on a recall card, the results screen
// and the writing mode.
import { h } from './dom.js';
import { button, chip, sheet } from './components.js';
import { speak } from './speech.js';
import { gridBox, diagramRow, rowBoxSize } from './strokes.js';
import { familyGlyph } from './glyph.js';
import { speedControl, strokeSpeed } from './speed.js';
import { drillView } from './drill.js';
import { familyView, familyTitle, entryForChar } from './family.js';
import * as store from '../data/store.js';
import { strokeData } from '../data/strokes.js';
import { charSets } from '../data/chars.js';
import { chineseChars, isSentence } from '../core/extract.js';
import { pinyinLabel, charWarnings, exampleUnderline } from '../core/lists.js';
import { hskMatches } from '../core/hsk.js';
import { hskDictionary } from '../data/hsk.js';
import { pictureEl } from './picture.js';
import { loadPictureIndex } from '../data/packs.js';
import { partsData, radicalStrokes } from '../data/parts.js';
import { hskChildCount } from '../core/parts.js';
import { WRITE_MAX_CHARS } from '../core/strokes.js';
import { isDue, boxLabel } from '../core/srs.js';
import { startOfDay, DAY } from '../core/util.js';
import { exampleNode, partsNode, pinyinNode, sayButton } from '../screens/practice/recall.js';
import { posLine } from './pos.js';

function say(text) {
  const s = store.settings();
  speak(text, { rate: s.speechRate, voiceURI: s.voiceURI });
}

// The sentences of an HSK entry, each with its speaker. more: on the page of one of the owner's
// words, below its own sentence (own), which is left out here if the dictionary has it too.
// HSK 1-3 words have three sentences, HSK 4-6 words one: "Examples", "Example", "Another example".
const examplesLabel = (n, more) => (more ? (n > 1 ? 'More examples' : 'Another example') : n > 1 ? 'Examples' : 'Example');

function hskExamples(he, { more = false, own = '', noEnglish = false } = {}) {
  const examples = he.examples.filter((x) => x.text !== own);
  if (!examples.length) return null;
  return h(
    'div',
    { class: 'rc-block wd-hsk' },
    h('div', { class: 'rc-block-label' }, `${examplesLabel(examples.length, more)} · HSK ${he.hsk}`),
    examples.map((x) => {
      const ul = exampleUnderline({ word: he.word, example: x.text });
      const zh = ul ? [x.text.slice(0, ul.start), h('span', { class: 'rc-ul' }, x.text.slice(ul.start, ul.end)), x.text.slice(ul.end)] : [x.text];
      return h(
        'div',
        { class: 'wd-ex' },
        h('div', { class: 'wd-ex-zh' }, h('div', { class: 'rc-example-zh kai', lang: 'zh' }, zh), sayButton(x.text, say, { className: 'rc-example-say' })),
        x.pinyin ? h('div', { class: 'rc-example-py', lang: 'zh-Latn' }, x.pinyin) : null,
        x.meaning && !noEnglish ? h('div', { class: 'rc-example-en' }, x.meaning) : null,
        x.unsure ? h('div', { class: 'rc-unsure' }, 'The AI was not sure about this sentence: check it.') : null,
      );
    }),
  );
}

// "today" | "tomorrow" | "in 3 days"
function whenText(due, now) {
  if (due <= now) return 'today';
  const days = Math.round((startOfDay(due) - startOfDay(now)) / DAY);
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

// An entry's progress line: { text, due }, or null when it has never been practised.
export function statusOf(p, now = Date.now()) {
  if (!p || !p.seen) return null;
  if (isDue(p, now)) return { text: `${boxLabel(p.box)} · due for review`, due: true };
  return { text: `${boxLabel(p.box)} · next review ${whenText(p.due, now)}`, due: false };
}

// Characters that deserve a look: missing from the app's fonts (red) or not common (orange).
export function warningOf(entry, sets) {
  const w = charWarnings(entry.word, sets);
  if (w.missing.length) return { text: `Not in the app's fonts (a traditional or rare character?): ${w.missing.join(' ')}`, red: true };
  if (w.rare.length) return { text: `Unusual character, check it: ${w.rare.join(' ')}`, red: false };
  return null;
}

// A word page is being prepared: a second tap meanwhile does nothing. Once its sheet is up, the
// sheet itself covers the page (and lets taps through again as soon as it starts closing).
let opening = false;

// entry: the word; entries: its list's entries (for the characters listed under it); progress:
// its progress record when the caller has it (else it is read here); drill: open straight into
// "Write it". Resolves with the sheet, or null.
export async function showWord(entry, { entries = [], progress, drill = false } = {}) {
  if (!entry || opening) return null;
  opening = true;
  try {
    return await open(entry, { entries, progress, drill });
  } finally {
    opening = false;
  }
}

async function open(entry, { entries, progress, drill }) {
  const chars = [...chineseChars(entry.word || '')];
  const [datas, sets, p, dict, , blacks] = await Promise.all([
    Promise.all(chars.map((ch) => strokeData(ch))),
    charSets(),
    // An HSK word or a character looked up from a family is not practised: no progress.
    progress !== undefined || entry.hsk || entry.lookup ? progress || null : store.getProgress([entry.id]).then((m) => m.get(entry.id) || null, () => null),
    hskDictionary(),
    loadPictureIndex(),
    // The radical of each character (drawn black, the rest orange); all black when unknown.
    Promise.all(chars.map((ch) => strokeData(ch).then((d) => (d ? radicalStrokes(ch, d.strokes.length) : [])))),
  ]);
  const settings = store.settings();
  const writable = chars.length > 0 && chars.length <= WRITE_MAX_CHARS && datas.every(Boolean);

  const host = h('div', { class: 'wd' });
  let closed = false;
  let drillNow = null;
  let familyNow = null;
  const s = sheet({
    title: pinyinLabel(entry) || entry.word,
    content: host,
    className: 'wd-sheet',
    // Runs once the sheet has slid away.
    onClose: () => {
      closed = true;
      if (drillNow) drillNow.destroy();
      if (familyNow) familyNow.destroy();
      releaseAll();
    },
  });
  // The room inside the sheet (its body has a 16 px gutter on each side).
  const width = Math.max(240, Math.min(s.body.clientWidth || innerWidth, 640) - 32);

  /* ---------- how to write it: the boxes, the diagram, the controls ---------- */

  const items = chars.map((ch, i) => ({ ch, data: datas[i], black: blacks[i], index: i }));
  const drawable = items.filter((it) => it.data);
  const size = rowBoxSize(chars.length, width);
  let selected = null;
  let run = 0; // the "draw the word" sequence running now; a newer one (or a tap) stops it
  let nextStroke = 0;

  const charTitle = h('div', { class: 'wd-char-title' });
  const diagramHost = h('div', { class: 'wd-diagram' });
  const boxEls = items.map((it) => {
    if (!it.data) {
      return h('div', { class: 'wd-box wd-nodata kai', lang: 'zh', style: { width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.62)}px` }, title: 'No stroke data for this character' }, it.ch);
    }
    it.box = gridBox(size, { className: 'wd-box' });
    const el = it.box.el;
    el.dataset.char = it.ch;
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    el.setAttribute('aria-label', `${it.ch}, ${it.data.strokes.length} strokes: draw it again`);
    el.addEventListener('click', () => pick(it));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick(it);
      }
    });
    return el;
  });

  // One stroke player per character, in its box (plain SVG: nothing to give back).
  function makeGlyphs() {
    for (const it of drawable) {
      it.glyph = familyGlyph(it.data, size, { inherited: it.black, label: it.ch, grid: false, outline: true, dot: true, number: true, speed: strokeSpeed });
      it.box.target.replaceChildren(it.glyph.el);
    }
  }

  function releaseAll() {
    run += 1;
    for (const it of drawable) it.glyph?.stop();
  }

  const stopAll = releaseAll;

  // Draws the characters one after the other, from empty boxes.
  async function playAll() {
    const mine = ++run;
    nextStroke = 0;
    for (const it of drawable) it.glyph.clear();
    for (const it of drawable) {
      if (mine !== run || closed) return;
      if (!(await it.glyph.play())) return;
    }
  }

  function select(it) {
    selected = it;
    nextStroke = 0;
    for (const x of drawable) x.box.el.classList.toggle('wd-selected', drawable.length > 1 && x === it);
    const n = it.data.strokes.length;
    charTitle.replaceChildren(h('span', { class: 'kai', lang: 'zh' }, it.ch), ` · ${n} ${n === 1 ? 'stroke' : 'strokes'}`);
    diagramHost.replaceChildren(diagramRow(it.data));
  }

  // A tap on a box: that character is drawn again and its diagram shown.
  function pick(it) {
    run += 1; // the word's sequence stops after the character it is drawing
    select(it);
    for (const x of drawable) if (x !== it) x.glyph.stop(); // the others shown whole
    it.glyph.play();
  }

  // One stroke per tap of the chosen character, from the start again after the last one.
  async function oneStroke() {
    if (!selected) return;
    run += 1;
    const total = selected.data.strokes.length;
    if (nextStroke >= total) nextStroke = 0;
    for (const x of drawable) if (x !== selected) x.glyph.stop();
    const i = nextStroke;
    nextStroke += 1;
    await selected.glyph.stroke(i);
  }

  const controls = drawable.length
    ? h(
        'div',
        { class: 'wd-controls' },
        button({ label: 'Play again', icon: 'play', variant: 'tinted', onTap: () => playAll() }),
        button({ label: 'One stroke', icon: 'arrowRight', variant: 'tinted', onTap: () => oneStroke() }),
        speedControl(),
        button({ label: 'Hear it', icon: 'speaker', variant: 'plain', onTap: () => say(entry.word) }),
      )
    : h('div', { class: 'wd-controls' }, button({ label: 'Hear it', icon: 'speaker', variant: 'plain', onTap: () => say(entry.word) }));

  /* ---------- the details (what the entry sheet showed) ---------- */

  const status = statusOf(p);
  const warning = warningOf(entry, sets);
  const famHost = h('div', { class: 'wd-fam-host' });
  // A word of a picture pack is shown without English (Chinese, pinyin and Vietnamese only).
  const noEnglish = !!entry.pack;
  const wordEl = h(
    'div',
    { class: 'wd-word' },
    pictureEl(entry, { size: 'card', className: 'wd-pic' }),
    h('div', { class: 'wd-boxes' }, boxEls),
    settings.showPrint && !isSentence(entry.word) ? h('div', { class: 'wd-print print', lang: 'zh' }, entry.word) : null,
    drawable.length ? h('div', { class: 'wd-char' }, charTitle, diagramHost) : h('p', { class: 'wd-note' }, 'No stroke data for these characters.'),
    controls,
    writable ? button({ label: 'Write it', icon: 'pencil', size: 'large', block: true, className: 'wd-write', onTap: () => openDrill() }) : null,
    drawable.length ? h('p', { class: 'sk-note' }, 'Mainland China stroke order. Your textbook has the last word.') : null,
    h('div', { class: 'rc-row' }, pinyinNode(entry, 'rc-pinyin'), entry.meaning ? h('div', { class: 'rc-meaning' }, entry.meaning) : null),
    // The part of speech: the word's own, else the HSK dictionary's for the same word and reading.
    posLine(entry.partOfSpeech ? entry : (entry.hsk ? null : hskMatches(entry, dict.byWord).find((he) => he.partOfSpeech)) || {}, say),
    entry.unsure ? h('div', { class: 'rc-unsure' }, 'The AI was not sure about this line: check it.') : null,
    warning ? h('div', { class: ['ent-warn', warning.red && 'red'] }, warning.text) : null,
    entry.hsk ? hskExamples(entry) : exampleNode(entry, { speak: say }),
    entry.hsk ? null : hskMatches(entry, dict.byWord).map((he) => hskExamples(he, { more: true, own: entry.example, noEnglish })),
    partsNode(entry, entries),
    famHost,
    entry.hsk || entry.lookup ? null : h('div', { class: 'rc-block' }, h('div', { class: 'rc-block-label' }, 'Progress'), h('div', { class: ['ent-status', status?.due && 'due'] }, status ? status.text : 'New · not practised yet')),
  );

  /* ---------- Write it ---------- */

  function openDrill() {
    stopAll();
    drillNow = drillView({ entry, entries, chars, datas, width, speak: say, onBack: () => showWordView() });
    host.replaceChildren(drillNow.el);
    s.body.scrollTop = 0;
  }

  /* ---------- Families: the parts its characters share with other HSK 1-6 characters ---------- */

  // Filled once the Families data is in (it is not needed to open the page). Each character's
  // own family first, then the families of its parts; a side part shows its Chinese name.
  partsData().then((data) => {
    if (closed) return;
    const keys = [];
    for (const ch of new Set(chars)) {
      const rec = data.chars.get(ch);
      if (!rec) continue;
      for (const key of [ch, ...rec.parts.map((pt) => pt.key)]) {
        if (!keys.includes(key) && hskChildCount(data.chars, data.index, key) > 0) keys.push(key);
      }
    }
    if (!keys.length) return;
    famHost.replaceChildren(
      h(
        'div',
        { class: 'rc-block wd-fam' },
        h('div', { class: 'rc-block-label' }, 'Families'),
        h(
          'div',
          { class: 'wd-fam-chips' },
          keys.slice(0, 8).map((key) => {
            const r = data.byKey.get(key);
            const rec = data.chars.get(key);
            return chip({
              label: [h('span', { class: 'wd-fam-glyph', lang: 'zh' }, r ? r.form : key), h('span', { class: 'wd-fam-name', lang: r ? 'zh' : 'zh-Latn' }, r ? r.zh : rec?.pinyin || '')],
              className: 'wd-fam-chip',
              onTap: () => openFamily(key, data),
            });
          }),
        ),
      ),
    );
  });

  // The family opens here, in the sheet, with "‹ The word" to come back; a tap on one of its
  // characters closes this page and opens that character's.
  let familyOpening = false;
  async function openFamily(key, data) {
    if (familyOpening) return;
    familyOpening = true;
    try {
      const view = await familyView(key, {
        onOpenChar: async (ch) => {
          await s.close();
          const next = await entryForChar(ch);
          showWord(next.entry, { entries: next.entries });
        },
      });
      if (closed) return view.destroy();
      stopAll();
      familyNow = view;
      const back = button({ label: 'The word', icon: 'chevronLeft', variant: 'plain', size: 'small', className: 'dr-back', onTap: () => showWordView() });
      host.replaceChildren(h('div', { class: 'wd-family' }, h('div', { class: 'dr-top' }, back), h('div', { class: 'wd-fam-title', lang: 'zh' }, familyTitle(data, key)), view.el));
      s.body.scrollTop = 0;
      view.start();
    } finally {
      familyOpening = false;
    }
  }

  // Back from Write it or a family: the word is drawn again (it was stopped half-way, or never
  // drawn when the page opened straight into Write it).
  function showWordView() {
    if (drillNow) drillNow.destroy();
    drillNow = null;
    if (familyNow) familyNow.destroy();
    familyNow = null;
    host.replaceChildren(wordEl);
    s.body.scrollTop = 0;
    if (drawable.length) playAll();
  }

  host.replaceChildren(wordEl);
  if (drawable.length) {
    makeGlyphs();
    select(drawable[0]);
  }
  if (drill && writable) openDrill();
  else if (drawable.length) playAll();
  return s;
}
