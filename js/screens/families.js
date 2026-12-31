// Families tab (字族): a dictionary of character parts. Your maps (the owner's ten family maps),
// the side parts by position (氵 三点水, 宀 宝盖头… the owner's table of 61), then the characters
// that two or more HSK 1-6 characters are built on. A search finds a family by a character
// (请 → 讠 and 青), by pinyin, English, a Chinese part name in pinyin or a Vietnamese name.
// A tap opens the family (screens/family.js).
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { screen, section } from '../ui/components.js';
import { push } from '../ui/router.js';
import { familyGlyph } from '../ui/glyph.js';
import { partsData, hasFamily } from '../data/parts.js';
import { formData } from '../data/strokes.js';
import { hskChildCount, keyGlyph, searchFamilies } from '../core/parts.js';
import { debounce } from '../core/util.js';
import * as store from '../data/store.js';
import { cleanProgress } from '../core/basics.js';

const TILE_GLYPH = 40;

export default async function create() {
  const data = await partsData();
  const count = (key) => hskChildCount(data.chars, data.index, key);
  // A tile: the part (a character in KaiTi, a side form drawn from its strokes: the fonts have
  // no side forms), its name or reading, and how many HSK 1-6 characters are built on it.
  function tile(key) {
    const r = data.byKey.get(key);
    const ch = keyGlyph(key);
    const rec = data.chars.get(ch);
    const glyph = h('span', { class: 'fm-tile-glyph kai', lang: 'zh' }, rec ? ch : '');
    if (!rec) {
      formData(ch).then((d) => {
        if (d) glyph.replaceChildren(familyGlyph(d, TILE_GLYPH, { inherited: d.strokes.map((_, i) => i), grid: false, label: ch }).el);
      });
    }
    const n = count(key);
    return h(
      'button',
      { type: 'button', class: 'fm-tile', dataset: { key }, 'aria-label': `${r ? `${r.form} ${r.zh}, ${r.english}` : ch}: ${n} HSK characters`, onClick: () => push('family', { key }) },
      glyph,
      h('span', { class: 'fm-tile-name', lang: r ? 'zh' : 'zh-Latn' }, r ? r.zh : rec?.pinyin || ''),
      h('span', { class: 'fm-tile-sub' }, r ? `${r.english} · ${n}` : String(n)),
    );
  }
  const grid = (keys) => h('div', { class: 'fm-grid' }, keys.map(tile));

  /* ---------- the sections ---------- */

  const sections = [];
  sections.push(section({ header: 'Your maps', footer: 'The ten families of your HSK 1–3 map.', className: 'fm-section', plain: true, children: [grid(data.maps)] }));
  const groups = [...new Set(data.radicals.map((r) => r.group))];
  for (const g of groups) {
    const keys = data.radicals.filter((r) => r.group === g && count(r.key) > 0).map((r) => r.key);
    if (keys.length) sections.push(section({ header: `Side parts · ${g}`, className: 'fm-section', plain: true, children: [grid(keys)] }));
  }
  const taken = new Set([...data.maps, ...data.radicals.map((r) => r.key)]);
  const charKeys = [...data.index.keys()]
    .filter((k) => data.chars.has(k) && !taken.has(k) && count(k) >= 2)
    .sort((a, b) => data.chars.get(a).count - data.chars.get(b).count || data.chars.get(a).pinyin.localeCompare(data.chars.get(b).pinyin));
  sections.push(section({ header: 'Characters', footer: 'Each is part of two or more HSK 1–6 characters. Fewest strokes first.', className: 'fm-section', plain: true, children: [grid(charKeys)] }));

  /* ---------- Basics (入门): the way into the seven lessons ---------- */

  const basicsSub = h('span', { class: 'bs-entry-sub' });
  const showBasics = () => {
    const done = cleanProgress(store.settings().basics).done.length;
    basicsSub.textContent = done ? `${done} of 7 lessons passed` : 'Seven short lessons: strokes, stroke order, parts, radicals';
  };
  showBasics();
  const offBasics = store.onChange((d) => {
    if (d.store === 'all' || (d.store === 'settings' && d.key === 'basics')) showBasics();
  });
  const basicsEntry = h(
    'button',
    { type: 'button', class: 'bs-entry', onClick: () => push('basics') },
    h('span', { class: 'bs-entry-glyph kai', lang: 'zh' }, '入门'),
    h('span', { class: 'bs-entry-text' }, h('span', { class: 'bs-entry-kicker' }, 'Basics · rùmén'), h('span', { class: 'bs-entry-title' }, 'How Chinese characters work'), basicsSub),
    icon('chevronRight', { size: 18 }),
  );

  /* ---------- the search ---------- */

  const results = h('div', { class: 'fm-results', hidden: true });
  const input = h('input', {
    type: 'search',
    class: 'lists-search-input',
    placeholder: 'Search: 请, qing, water, sandianshui',
    'aria-label': 'Search families',
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    enterkeyhint: 'search',
    onInput: () => {
      searchEl.classList.toggle('has-text', input.value !== '');
      run();
    },
    onKeydown: (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        input.blur();
      }
    },
  });
  const clearBtn = h(
    'button',
    {
      type: 'button',
      class: 'lists-clear',
      'aria-label': 'Clear search',
      tabindex: '-1',
      onPointerdown: (e) => e.preventDefault(),
      onMousedown: (e) => e.preventDefault(),
      onClick: () => {
        input.value = '';
        searchEl.classList.remove('has-text');
        render('');
        input.focus();
      },
    },
    h('span', { class: 'lists-clear-dot' }, icon('close')),
  );
  const searchEl = h('div', { class: 'lists-search', role: 'search' }, h('label', { class: 'lists-search-field' }, icon('search'), input), clearBtn);

  function render(q) {
    const query = q.trim();
    results.hidden = !query;
    for (const s of sections) s.hidden = !!query;
    basicsEntry.hidden = !!query;
    if (!query) return results.replaceChildren();
    const keys = searchFamilies(data, query, { hasFamily: (k) => hasFamily(data, k) && count(k) > 0 }).slice(0, 40);
    results.replaceChildren(
      keys.length
        ? section({ header: 'Families', className: 'fm-section', plain: true, children: [grid(keys)] })
        : h('div', { class: 'lists-noresults' }, h('div', { class: 'lists-noresults-title' }, 'No Results'), h('div', { class: 'lists-noresults-text' }, `No family for “${query}”.`)),
    );
  }
  const run = debounce(() => render(input.value), 150);

  const s = screen({
    title: 'Families',
    subtitle: '字族 · how characters grow from their parts',
    tab: 'families',
    className: 'families-screen',
    body: [basicsEntry, searchEl, results, ...sections],
  });
  return { el: s.el, title: 'Families', onDestroy: offBasics };
}
