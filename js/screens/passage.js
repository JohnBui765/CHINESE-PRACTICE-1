// One passage on 稿纸, laid out with Hanzi Grid's own line rules, so the rows break where they
// break on its PDF. Made for reading and visual revision, without leaving the page:
//   - a tap on a character: a large box pops up over the page and writes it stroke by stroke
//     (a tap on the box writes it again; a tap elsewhere or a scroll closes it; a tap on another
//     character moves it there). The speed bar sets how fast.
//   - a long press: the character's word page (meaning, numbered strokes, Write it, Families).
//   - Pinyin: the answer key's pinyin over each box (hidden at first, like the PDF's practice page).
//   - Compare: each row in KaiTi with the same row in the device's print typeface under it, box
//     for box, without pinyin, to learn both shapes.
//   - Boxes per row: 15, 18 or 20, as on Hanzi Grid's 12, 10 and 8.5 mm PDFs.
// Under the grid: every sentence with its pinyin, its English and a speaker (the PDF's answer key).
// params: { passageId }
import { h } from '../ui/dom.js';
import { screen, segmented, chip, emptyState, actionSheet, confirm, toast } from '../ui/components.js';
import { push, pop } from '../ui/router.js';
import { saveFile } from '../ui/files.js';
import { showWord } from '../ui/word.js';
import { entryForChar } from '../ui/family.js';
import { gaozhiGrid, boxGestures, strokePopup, STROKE_SPEEDS } from '../ui/gaozhi.js';
import { speak } from '../ui/speech.js';
import { sayButton } from './practice/recall.js';
import * as store from '../data/store.js';
import { readPassage, gaozhiRows, columnsOf, PASSAGE_COLUMNS } from '../core/gaozhi.js';
import { toPassageText } from '../core/grid/passage.js';
import { safeFileName } from '../core/extract.js';
import { debounce } from '../core/util.js';

function say(text) {
  const s = store.settings();
  speak(text, { rate: s.speechRate, voiceURI: s.voiceURI });
}

// The tapped character's page. A second tap while it loads does nothing (showWord ignores it).
async function openChar(ch) {
  const { entry, entries } = await entryForChar(ch);
  showWord(entry, { entries });
}

// Pop once the router is free.
async function leave(tries = 8) {
  if (await pop()) return;
  if (tries > 0) setTimeout(() => leave(tries - 1), 120);
}

// The sentence list: a heading (the title, its pinyin and English), then each sentence.
function sentenceList(passage) {
  const t = passage.title;
  const heading = t
    ? h(
        'div',
        { class: 'ps-heading' },
        h('span', { class: 'ps-heading-zh kai', lang: 'zh' }, t.text),
        t.pinyin ? h('span', { class: 'ps-heading-py', lang: 'zh-Latn' }, t.pinyin) : null,
        t.meaning ? h('span', { class: 'ps-heading-en' }, t.meaning) : null,
      )
    : h('div', { class: 'ps-heading' }, h('span', { class: 'ps-heading-zh kai', lang: 'zh' }, '句子'), h('span', { class: 'ps-heading-py', lang: 'zh-Latn' }, 'jùzi · Sentences'));
  let last = null;
  const rows = passage.sentences
    .filter((s) => s.text)
    .map((s, i) => {
      const newPara = last !== null && s.paragraph !== last;
      last = s.paragraph;
      return h(
        'div',
        { class: ['ps-sent', newPara && 'ps-new-para'] },
        h('span', { class: 'ps-sent-n' }, `${i + 1}.`),
        h('span', { class: 'ps-sent-zh kai', lang: 'zh' }, s.text),
        sayButton(s.text, say, { className: 'ps-sent-say' }),
        s.pinyin ? h('span', { class: 'ps-sent-py', lang: 'zh-Latn' }, s.pinyin) : null,
        s.meaning ? h('span', { class: 'ps-sent-en' }, s.meaning) : null,
      );
    });
  return h('div', { class: 'ps-sentences' }, heading, rows);
}

export default async function create(params, ctx = {}) {
  let record = await store.getPassage(params.passageId);
  if (!record) {
    const s = screen({ title: 'Passage', back: { label: ctx.backLabel || 'Passages' }, body: [emptyState({ icon: 'quote', title: 'Passage not found', message: 'It may have been deleted.' })] });
    return { el: s.el, title: 'Passage', missing: true };
  }

  let showPinyin = false;
  let compare = false;
  let passage = readPassage(record.rawText, record.name);
  let grid = null;

  const speedOf = () => (STROKE_SPEEDS[store.settings().passageSpeed] ? store.settings().passageSpeed : 'normal');
  const pinyinChip = chip({ label: 'Pinyin', className: 'ps-chip', onTap: () => togglePinyin() });
  const compareChip = chip({ label: 'Compare', className: 'ps-chip', onTap: () => toggleCompare() });
  const cols = segmented({
    options: PASSAGE_COLUMNS.map((n) => ({ value: n, label: String(n) })),
    value: columnsOf(store.settings().passageColumns),
    ariaLabel: 'Boxes per row',
    onChange: (n) => store.setSetting('passageColumns', n),
  });
  const speed = segmented({
    options: [
      { value: 'slow', label: 'Slow' },
      { value: 'normal', label: 'Normal' },
      { value: 'fast', label: 'Fast' },
    ],
    value: speedOf(),
    ariaLabel: 'Stroke speed',
    onChange: (v) => {
      popup.hide();
      store.setSetting('passageSpeed', v);
    },
  });
  const gridHost = h('div', { class: 'gz-wrap' });
  const listHost = h('div');

  const s = screen({
    title: record.name || 'Passage',
    largeTitle: false,
    back: { label: ctx.backLabel || 'Passages' },
    actions: [{ icon: 'ellipsis', ariaLabel: 'More', onTap: () => more() }],
    className: 'passage-screen',
    body: [
      h(
        'div',
        { class: 'ps-controls' },
        h('div', { class: 'ps-chips' }, pinyinChip, compareChip),
        h('div', { class: 'ps-control' }, h('span', { class: 'ps-control-label' }, 'Boxes'), cols),
      ),
      h('div', { class: 'ps-controls' }, h('div', { class: 'ps-control ps-speed' }, h('span', { class: 'ps-control-label' }, 'Strokes'), speed)),
      h('p', { class: 'ps-hint' }, 'Tap a character to see it written. Hold it for its meaning and practice.'),
      gridHost,
      listHost,
    ],
  });

  /* ---------- the pop-up, the gestures ---------- */

  const popup = strokePopup(s.el, s.scroll, { speedOf });
  const offGestures = boxGestures(gridHost, {
    onTap: (box) => popup.show(box),
    onHold: (box) => {
      popup.hide();
      openChar(box.dataset.ch);
    },
  });
  // A tap outside the pop-up and the characters closes it; so does scrolling the page.
  const onDown = (e) => {
    if (popup.isOpen() && !popup.el.contains(e.target) && !e.target.closest('[data-ch]')) popup.hide();
  };
  s.el.addEventListener('pointerdown', onDown, true);
  let scrollFrom = 0;
  const onScroll = () => {
    if (!popup.isOpen()) scrollFrom = s.scroll.scrollTop;
    else if (Math.abs(s.scroll.scrollTop - scrollFrom) > 24) popup.hide();
  };
  s.scroll.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- the view controls ---------- */

  function setChips() {
    pinyinChip.classList.toggle('selected', showPinyin && !compare);
    pinyinChip.disabled = compare;
    pinyinChip.setAttribute('aria-pressed', String(showPinyin && !compare));
    compareChip.classList.toggle('selected', compare);
    compareChip.setAttribute('aria-pressed', String(compare));
  }

  function togglePinyin() {
    showPinyin = !showPinyin;
    if (grid) grid.setPinyin(showPinyin);
    setChips();
  }

  function toggleCompare() {
    compare = !compare;
    popup.hide();
    if (grid) grid.setCompare(compare);
    setChips();
  }

  function render() {
    popup.hide();
    const columns = columnsOf(store.settings().passageColumns);
    cols.setValue(columns);
    speed.setValue(speedOf());
    grid = gaozhiGrid(gaozhiRows(passage, columns), { columns, showPinyin, compare });
    gridHost.replaceChildren(grid.el);
    listHost.replaceChildren(sentenceList(passage));
    setChips();
  }

  async function reload() {
    const latest = await store.getPassage(record.id);
    if (!latest) return;
    record = latest;
    passage = readPassage(record.rawText, record.name);
    s.setTitle(record.name || 'Passage');
    render();
  }

  async function more() {
    const choice = await actionSheet({
      title: record.name,
      actions: [
        { label: 'Edit passage', value: 'edit' },
        { label: 'Save as .txt file', value: 'export' },
        { label: 'Delete passage', value: 'delete', style: 'destructive' },
      ],
    });
    if (choice === 'edit') push('passage-import', { passageId: record.id }, { modal: true });
    else if (choice === 'export') exportPassage();
    else if (choice === 'delete') {
      const ok = await confirm({ title: `Delete “${record.name}”?`, message: 'The passage will be removed from this device.', confirmLabel: 'Delete', destructive: true });
      if (!ok) return;
      await store.deletePassage(record.id);
      toast('Passage deleted', { icon: 'trash', tone: 'red' });
      leave();
    }
  }

  // In Hanzi Grid's passage format, so its Passage tab can open it too.
  function exportPassage() {
    const text = toPassageText(passage);
    saveFile(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${safeFileName(record.name || 'passage')}.txt`).catch((err) => {
      console.error(err);
      toast('Could not save the file.', { icon: 'xCircle', tone: 'red' });
    });
  }

  const reloadSoon = debounce(() => reload().catch((err) => console.error(err)), 120);
  const unsubscribe = store.onChange(({ store: name, key }) => {
    if (name === 'passages' || name === 'all') reloadSoon();
    else if (name === 'settings' && key === 'passageColumns') render();
  });
  render();

  return {
    el: s.el,
    title: record.name || 'Passage',
    onHide: () => popup.hide(),
    onDestroy: () => {
      popup.hide();
      offGestures();
      s.el.removeEventListener('pointerdown', onDown, true);
      unsubscribe();
    },
  };
}
