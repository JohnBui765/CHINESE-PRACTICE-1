// One Basics lesson (data/basics/lessons.json): its sections as cards, each with a heading, the
// Chinese term with its pinyin and Vietnamese, a few sentences and a row of examples written by
// the stroke player at the shared stroke speed. A section's examples write themselves, one
// after the other, the first time the section comes onto the screen. Some sections carry more:
// the stroke names (with their Vietnamese), simplified and traditional pairs, the share of
// sound-part characters, the side parts met most. At the end, Write them yourself (the word
// page's Write it) and the footer's Check yourself (screens/basics-quiz.js). params: { id }.
import { h } from '../ui/dom.js';
import { screen, button, emptyState } from '../ui/components.js';
import { push, resetTo } from '../ui/router.js';
import { speedControl } from '../ui/speed.js';
import { familyGlyph } from '../ui/glyph.js';
import { showWord } from '../ui/word.js';
import { entryForChar } from '../ui/family.js';
import { basicsLessons, basicsStrokes, exampleBox, layoutIcon, staticGlyph, emptyGlyph, termLine, say } from '../ui/basics.js';
import { strokeData, formData } from '../data/strokes.js';
import { partsData } from '../data/parts.js';
import { soundShare } from '../core/basics.js';
import { hskChildCount, keyGlyph } from '../core/parts.js';

const EX_SIZE = 76;
const STROKE_SIZE = 56;

async function openChar(char, { drill = false } = {}) {
  const { entry, entries } = await entryForChar(char);
  showWord(entry, { entries, drill });
}

export default async function create({ id = '' } = {}, ctx = {}) {
  const [data, table, parts] = await Promise.all([basicsLessons(), basicsStrokes(), partsData()]);
  const lesson = data.lessons.find((l) => l.id === id);
  if (!lesson) {
    const s = screen({ title: 'Lesson', back: { label: ctx.backLabel || 'Basics' }, body: [emptyState({ icon: 'book', title: 'Lesson not found' })] });
    return { el: s.el, title: 'Lesson' };
  }
  const number = data.lessons.indexOf(lesson) + 1;
  const players = []; // per section: [{ play, stop }]
  let alive = true;

  /* ---------- the special parts of some sections ---------- */

  function strokeRows(classes) {
    const rows = table.strokes.filter((s) => classes.includes(s.cls));
    return h(
      'div',
      { class: 'bs-strokes' },
      rows.map((s) => {
        const box = h('span', { class: 'bs-stroke-box' }, emptyGlyph(STROKE_SIZE));
        strokeData(s.c).then((d) => d && box.replaceChildren(staticGlyph(d, STROKE_SIZE, { orange: [s.i], label: `${s.zh} in ${s.c}` })));
        return h(
          'button',
          { type: 'button', class: 'bs-stroke', 'aria-label': `${s.zh} ${s.py}, ${s.en}, ${s.vi}`, onClick: () => say(s.zh) },
          box,
          h(
            'span',
            { class: 'bs-stroke-text' },
            h('span', { class: 'bs-stroke-zh' }, h('span', { class: 'kai', lang: 'zh' }, s.zh), h('span', { class: 'bs-stroke-py', lang: 'zh-Latn' }, s.py), h('span', { class: 'bs-stroke-cls' }, String(s.cls))),
            h('span', { class: 'bs-stroke-vi', lang: 'vi' }, s.vi),
            h('span', { class: 'bs-stroke-en' }, `${s.en} · in ${s.c}`),
          ),
        );
      }),
    );
  }

  function pairsGrid(n) {
    return h(
      'div',
      { class: 'bs-pairs' },
      data.pairs.slice(0, n).map(([s, t]) =>
        h(
          'button',
          { type: 'button', class: 'bs-pair', 'aria-label': `${s}, traditional ${t}`, onClick: () => say(s) },
          h('span', { class: 'bs-pair-s kai', lang: 'zh-Hans' }, s),
          h('span', { class: 'bs-pair-t sys', lang: 'zh-Hant' }, t),
          h('span', { class: 'bs-pair-py' }, parts.chars.get(s)?.pinyin || ''),
        ),
      ),
      h('div', { class: 'bs-pairs-key' }, h('span', null, 'simplified'), h('span', null, 'traditional')),
    );
  }

  function statRows() {
    const row = (level) => {
      const s = soundShare(parts.chars, level);
      return h(
        'div',
        { class: 'bs-stat' },
        h('span', { class: 'bs-stat-label' }, level === 1 ? 'HSK 1' : `HSK 1–${level}`),
        h('span', { class: 'bs-stat-bar' }, h('span', { class: 'bs-stat-fill', style: { width: `${s.percent}%` } })),
        h('span', { class: 'bs-stat-value tabular' }, `${s.percent}%`),
        h('span', { class: 'bs-stat-of' }, `of ${s.all.toLocaleString('en-GB')}`),
      );
    };
    return h('div', { class: 'bs-stats' }, row(1), row(3), row(6), h('div', { class: 'bs-note' }, 'Characters with a part that gives the sound, counted in this app’s parts data (from Make Me a Hanzi).'));
  }

  function radicalTiles(n) {
    const keys = parts.radicals
      .map((r) => ({ r, n: hskChildCount(parts.chars, parts.index, r.key) }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n)
      .slice(0, n);
    return h(
      'div',
      { class: 'fm-grid bs-radicals' },
      keys.map(({ r, n: count }) => {
        const ch = keyGlyph(r.key);
        const glyph = h('span', { class: 'fm-tile-glyph kai', lang: 'zh' }, parts.chars.has(ch) ? ch : '');
        if (!parts.chars.has(ch)) formData(ch).then((d) => d && glyph.replaceChildren(familyGlyph(d, 40, { inherited: d.strokes.map((_, i) => i), grid: false, label: ch }).el));
        return h(
          'button',
          { type: 'button', class: 'fm-tile', 'aria-label': `${r.form} ${r.zh}, ${r.english}`, onClick: () => push('family', { key: r.key }) },
          glyph,
          h('span', { class: 'fm-tile-name', lang: 'zh' }, r.zh),
          h('span', { class: 'fm-tile-sub' }, `${r.english} · ${count}`),
        );
      }),
    );
  }

  /* ---------- the sections ---------- */

  const cards = lesson.sections.map((sec, k) => {
    const exRow = h('div', { class: 'bs-ex-row' });
    const list = [];
    players[k] = list;
    if (sec.ex?.length) {
      Promise.all(sec.ex.map((ex) => strokeData(ex.c))).then((all) => {
        if (!alive) return;
        sec.ex.forEach((ex, i) => {
          const box = exampleBox(ex, all[i], parts.chars.get(ex.c), EX_SIZE, { onOpen: (c) => openChar(c) });
          list.push(box);
          exRow.append(box.el);
        });
        if (card.dataset.seen === '1') playSection(k);
      });
    }
    const head = h(
      'div',
      { class: 'bs-card-head' },
      sec.layout ? layoutIcon(sec.layout, 40) : null,
      h('div', { class: 'bs-card-titles' }, h('h3', { class: 'bs-card-title' }, sec.title), termLine(sec)),
    );
    const card = h(
      'section',
      { class: 'bs-card', dataset: { k: String(k) } },
      head,
      sec.text.map((t) => h('p', { class: 'bs-text' }, t)),
      sec.strokes ? strokeRows(sec.strokes) : null,
      sec.pairs ? pairsGrid(sec.pairs) : null,
      sec.stat ? statRows() : null,
      sec.radicals ? radicalTiles(sec.radicals) : null,
      sec.link === 'families' ? button({ label: 'Open Families', icon: 'family', variant: 'tinted', onTap: () => resetTo('families') }) : null,
      sec.ex?.length ? exRow : null,
    );
    return card;
  });

  // The examples of a section write themselves one after the other, once.
  const playing = new Set();
  async function playSection(k) {
    if (playing.has(k) || !players[k]?.length) return;
    playing.add(k);
    for (const p of players[k]) {
      if (!alive) return;
      await p.play();
    }
  }
  const seen = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(
        (items) => {
          for (const it of items) {
            if (!it.isIntersecting) continue;
            it.target.dataset.seen = '1';
            seen.unobserve(it.target);
            playSection(Number(it.target.dataset.k));
          }
        },
        { threshold: 0.6 },
      )
    : null;

  const writeChips = h(
    'div',
    { class: 'bs-write' },
    [...(lesson.write || '')].map((c) =>
      h('button', { type: 'button', class: 'bs-write-chip kai', lang: 'zh', 'aria-label': `Write ${c}`, onClick: () => openChar(c, { drill: true }) }, c),
    ),
  );
  const writeCard = h(
    'section',
    { class: 'bs-card' },
    h('div', { class: 'bs-card-head' }, h('div', { class: 'bs-card-titles' }, h('h3', { class: 'bs-card-title' }, 'Write them yourself'), termLine({ zh: '写一写', py: 'xiě yi xiě', vi: 'tự viết' }))),
    h('p', { class: 'bs-text' }, 'Tap a character to trace it and then write it from memory.'),
    writeChips,
  );

  const intro = h(
    'div',
    { class: 'bs-intro' },
    h('div', { class: 'bs-kicker' }, `Lesson ${number} of ${data.lessons.length}`),
    termLine(lesson),
    h('div', { class: 'bs-speed' }, speedControl()),
  );

  const quizBtn = button({ label: 'Check yourself', icon: 'target', size: 'large', block: true, onTap: () => push('basics-quiz', { id: lesson.id }, { modal: true }) });
  const s = screen({
    title: lesson.title,
    back: { label: ctx.backLabel || 'Basics' },
    body: [intro, ...cards, writeCard],
    footer: [quizBtn],
    className: 'basics-lesson',
  });

  return {
    el: s.el,
    title: lesson.title,
    onShow: () => {
      if (seen) for (const c of cards) if (c.dataset.seen !== '1') seen.observe(c);
    },
    onHide: () => {
      for (const list of players) for (const p of list || []) p.stop();
      playing.clear();
    },
    onDestroy: () => {
      alive = false;
      seen?.disconnect();
      for (const list of players) for (const p of list || []) p.stop();
    },
  };
}
