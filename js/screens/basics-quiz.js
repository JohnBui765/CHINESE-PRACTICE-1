// The quiz at the end of a Basics lesson (a modal): ten questions made by js/core/basics.js from
// the app's own data, one at a time. A tap on an option answers it: green or red, the
// explanation in the footer, and, where it helps, the character written by the stroke player and
// said aloud. At the end: the score, the tick when it passes (7 of 10), the characters missed
// (a tap opens the word page), Try again (a new set of questions) and Done.
// Nothing here goes into the Today review: the best score and the tick are kept in the setting
// `basics`. params: { id }.
import { h } from '../ui/dom.js';
import { button, iconButton, progressBar, ring, emptyState } from '../ui/components.js';
import { pop } from '../ui/router.js';
import * as store from '../data/store.js';
import { strokeChars, glyphData } from '../data/strokes.js';
import { partsData } from '../data/parts.js';
import { familyGlyph } from '../ui/glyph.js';
import { strokeSpeed } from '../ui/speed.js';
import { showWord } from '../ui/word.js';
import { entryForChar } from '../ui/family.js';
import { basicsLessons, basicsStrokes, staticGlyph, emptyGlyph, say } from '../ui/basics.js';
import { makeQuiz, rngFrom, recordResult, passed, DEFAULT_PASS } from '../core/basics.js';

const SHOW_SIZE = 150;
const OPTION_SIZE = 96;
const PART_SIZE = 84;

let formsKeys = null;
function formKeys() {
  if (!formsKeys) {
    formsKeys = fetch('data/strokes/forms.json')
      .then((r) => (r.ok ? r.json() : {}))
      .then((d) => new Set(Object.keys(d)))
      .catch(() => new Set());
  }
  return formsKeys;
}

async function openChar(char) {
  const { entry, entries } = await entryForChar(char);
  showWord(entry, { entries });
}

export default async function create({ id = '' } = {}) {
  const [data, table, parts, chars, forms] = await Promise.all([basicsLessons(), basicsStrokes(), partsData(), strokeChars(), formKeys()]);
  const lesson = data.lessons.find((l) => l.id === id);
  const pass = data.pass || DEFAULT_PASS;
  const drawable = (p) => chars.has(p) || forms.has(p);

  const bar = progressBar(0);
  const counter = h('span', { class: 'pt-count tabular' });
  const closeBtn = iconButton({ icon: 'close', label: 'End the quiz', variant: 'gray', onTap: () => pop() });
  const top = h('header', { class: 'practice-top' }, closeBtn, h('div', { class: 'pt-progress' }, bar.el), counter);
  const stage = h('div', { class: 'practice-stage bq-stage' });
  const scroller = h('div', { class: 'scroll practice-scroll' }, stage);
  const fbTitle = h('div', { class: 'pf-title' });
  const fbDetail = h('div', { class: 'pf-detail' });
  const feedback = h('div', { class: 'pf-feedback', 'aria-live': 'polite' }, h('div', { class: 'pf-text' }, fbTitle, fbDetail));
  const primary = button({ label: 'Continue', size: 'large', block: true, onTap: () => advance() });
  const footer = h('footer', { class: 'practice-footer', dataset: { state: 'idle' } }, feedback, h('div', { class: 'pf-actions' }, primary));
  const el = h('section', { class: 'screen practice basics-quiz' }, top, scroller, footer);

  if (!lesson) {
    stage.replaceChildren(emptyState({ icon: 'book', title: 'Lesson not found' }));
    primary.disabled = true;
    return { el, title: 'Quiz' };
  }

  let questions = [];
  let at = 0;
  let right = 0;
  let answered = false;
  let missed = [];
  const cache = new Map(); // char -> stroke data (or null)
  let showGlyph = null; // the stroke player of the question's big box (after answering)

  async function load(cs) {
    await Promise.all(
      [...new Set(cs)].filter((c) => !cache.has(c)).map(async (c) => cache.set(c, await glyphData(c))),
    );
  }

  async function start() {
    questions = makeQuiz(lesson, { chars: parts.chars, strokes: table.strokes, pairs: data.pairs, drawable, rng: rngFrom(Date.now()) });
    at = 0;
    right = 0;
    missed = [];
    const needed = [];
    for (const q of questions) {
      if (q.show?.glyph) needed.push(q.show.glyph.c);
      if (q.show?.parts) needed.push(...q.show.parts);
      for (const o of q.options) if (o.glyph) needed.push(o.glyph.c);
    }
    await load(needed);
    footer.hidden = false;
    show();
  }

  const glyphFor = (spec, size) => {
    const d = cache.get(spec.c);
    return d ? staticGlyph(d, size, { orange: spec.orange || [], upto: spec.upto ?? null, outline: !!spec.outline, label: spec.c }) : emptyGlyph(size, spec.c);
  };

  function show() {
    const q = questions[at];
    if (!q) return finish();
    answered = false;
    showGlyph?.stop();
    showGlyph = null;
    bar.set(at / questions.length);
    counter.textContent = `${at + 1} / ${questions.length}`;
    footer.dataset.state = 'idle';
    fbTitle.textContent = '';
    fbDetail.textContent = '';
    primary.disabled = true;

    let showEl = null;
    if (q.show?.glyph) showEl = h('div', { class: 'bq-show' }, glyphFor(q.show.glyph, SHOW_SIZE));
    else if (q.show?.text) showEl = h('div', { class: 'bq-show' }, h('div', { class: ['bq-big', q.show.font || 'kai'], lang: 'zh-Hant' }, q.show.text));
    else if (q.show?.parts) {
      showEl = h(
        'div',
        { class: 'bq-show bq-parts' },
        q.show.parts.map((p, i) => h('div', { class: 'bq-part' }, glyphFor({ c: p }, PART_SIZE), h('div', { class: 'bq-part-word' }, q.show.words[i]))),
      );
    }
    const wide = q.options.some((o) => o.text && o.text.length > 14);
    const opts = q.options.map((o, i) =>
      h(
        'button',
        { type: 'button', class: ['bq-opt', o.glyph && 'glyph', o.kai && 'kai-opt', wide && 'wide'], dataset: { i: String(i) }, onClick: (e) => choose(i, e.currentTarget) },
        o.glyph ? glyphFor(o.glyph, OPTION_SIZE) : null,
        o.kai ? h('span', { class: 'kai', lang: 'zh' }, o.kai) : null,
        o.text ? h('span', { class: 'bq-opt-text' }, o.text) : null,
        o.sub ? h('span', { class: 'bq-opt-sub' }, o.sub) : null,
      ),
    );
    stage.replaceChildren(
      h(
        'div',
        { class: 'bq-card' },
        h('div', { class: 'rc-front-label' }, q.prompt),
        q.sub ? h('div', { class: 'bq-sub' }, q.sub) : null,
        showEl,
        h('div', { class: ['bq-opts', q.options.length === 3 && 'three'] }, opts),
      ),
    );
    scroller.scrollTop = 0;
  }

  function choose(i, btn) {
    if (answered) return;
    answered = true;
    const q = questions[at];
    const ok = i === q.answer;
    if (ok) right++;
    else missed.push(...(q.chars || []));
    for (const b of stage.querySelectorAll('.bq-opt')) {
      b.disabled = true;
      const k = Number(b.dataset.i);
      if (k === q.answer) b.classList.add('right');
      else if (k === i) b.classList.add('wrong');
    }
    btn.blur();
    footer.dataset.state = ok ? 'right' : 'wrong';
    fbTitle.textContent = ok ? 'Right' : 'Not quite';
    fbDetail.textContent = q.explain || '';
    if (q.speak) say(q.speak); // inside the tap, so iOS allows it
    // The character written in full, in its true order.
    if (q.play && cache.get(q.play)) {
      const d = cache.get(q.play);
      showGlyph = familyGlyph(d, SHOW_SIZE, { inherited: d.strokes.map((_, k) => k), label: q.play, outline: true, dot: true, number: true, speed: strokeSpeed });
      const box = stage.querySelector('.bq-show');
      if (box && q.show?.glyph) {
        box.replaceChildren(showGlyph.el);
        showGlyph.play();
      }
    }
    primary.disabled = false;
    primary.querySelector('span').textContent = at + 1 < questions.length ? 'Continue' : 'See the score';
  }

  function advance() {
    if (!answered) return;
    at++;
    show();
  }

  async function finish() {
    showGlyph?.stop();
    bar.set(1);
    counter.textContent = '';
    footer.hidden = true;
    const total = questions.length;
    const ok = passed(right, total, pass);
    const before = store.settings().basics;
    await store.setSetting('basics', recordResult(before, lesson.id, right, total, pass));
    const pct = total ? Math.round((100 * right) / total) : 0;
    const tone = ok ? 'var(--green)' : 'var(--orange)';
    const r = ring({ fraction: 0, size: 132, stroke: 11, label: `${right}/${total}`, color: tone, labelSize: 30 });
    requestAnimationFrame(() => r.set(pct / 100));
    const need = Math.ceil(pass * total);
    const missedChars = [...new Set(missed)].filter((c) => parts.chars.has(c));
    stage.replaceChildren(
      h(
        'div',
        { class: 'res-hero bq-result' },
        r.el,
        h('div', { class: 'res-title' }, ok ? 'Lesson passed' : 'Nearly there'),
        h('div', { class: 'res-sub' }, ok ? `${lesson.title} is ticked on the Basics list.` : `${need} of ${total} right passes the lesson. Each try has new questions.`),
        missedChars.length
          ? h(
              'div',
              { class: 'bq-missed' },
              h('div', { class: 'bq-missed-label' }, 'Look these up again'),
              h('div', { class: 'bs-write' }, missedChars.map((c) => h('button', { type: 'button', class: 'bs-write-chip kai', lang: 'zh', onClick: () => openChar(c) }, c))),
            )
          : null,
        h(
          'div',
          { class: 'bq-end' },
          button({ label: 'Try again', icon: 'refresh', variant: 'tinted', size: 'large', block: true, onTap: () => start() }),
          button({ label: 'Done', size: 'large', block: true, onTap: () => pop() }),
        ),
      ),
    );
  }

  await start();
  return { el, title: 'Quiz', onDestroy: () => showGlyph?.stop() };
}
