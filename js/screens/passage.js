// One passage on 稿纸, laid out with Hanzi Grid's own line rules, so the rows break where they
// break on its PDF. Above the grid: boxes per row (15, 18, 20, as on the 12, 10 and 8.5 mm PDFs)
// and Show pinyin (the answer key's pinyin over each box; hidden at first, like the PDF's practice
// page). A tap on a character opens its word page: a large box that writes it stroke by stroke,
// its numbered diagram, Write it, Families. Under the grid: every sentence with its pinyin, its
// English and a speaker, as in the PDF's answer key.
// params: { passageId }
import { h } from '../ui/dom.js';
import { screen, segmented, button, emptyState, actionSheet, confirm, toast } from '../ui/components.js';
import { push, pop } from '../ui/router.js';
import { saveFile } from '../ui/files.js';
import { showWord } from '../ui/word.js';
import { entryForChar } from '../ui/family.js';
import { gaozhiGrid } from '../ui/gaozhi.js';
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
  let passage = readPassage(record.rawText, record.name);
  let grid = null;

  const pinyinBtn = button({ label: 'Show pinyin', icon: 'eye', variant: 'tinted', size: 'small', onTap: () => togglePinyin() });
  const cols = segmented({
    options: PASSAGE_COLUMNS.map((n) => ({ value: n, label: String(n) })),
    value: columnsOf(store.settings().passageColumns),
    ariaLabel: 'Boxes per row',
    onChange: (n) => store.setSetting('passageColumns', n),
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
      h('div', { class: 'ps-controls' }, h('span', { class: 'ps-cols-label' }, 'Boxes per row'), cols, pinyinBtn),
      h('p', { class: 'ps-hint' }, 'Tap a character to see how it is written.'),
      gridHost,
      listHost,
    ],
  });

  function togglePinyin() {
    showPinyin = !showPinyin;
    if (grid) grid.setPinyin(showPinyin);
    pinyinBtn.querySelector('span').textContent = showPinyin ? 'Hide pinyin' : 'Show pinyin';
  }

  function render() {
    const columns = columnsOf(store.settings().passageColumns);
    cols.setValue(columns);
    grid = gaozhiGrid(gaozhiRows(passage, columns), { columns, showPinyin, onTapChar: openChar });
    gridHost.replaceChildren(grid.el);
    listHost.replaceChildren(sentenceList(passage));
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
    onDestroy: () => unsubscribe(),
  };
}
