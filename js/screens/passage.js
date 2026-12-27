// One passage on 稿纸, laid out with Hanzi Grid's own line rules, so the rows break where they
// break on its PDF. Made for reading and visual revision, without leaving the page:
//   - a tap on a character: a large box pops up over the page and writes it stroke by stroke
//     (a tap on the box writes it again; a tap elsewhere or a scroll closes it; a tap on another
//     character moves it there). The stroke speed is the app's shared one (nine levels, 0.25× to
//     3×, js/ui/speed.js): a change in the panel applies from the next stroke.
//   - a long press: the character glows; lift there for its word page (meaning, numbered
//     strokes, Write it, Families), or drag across more characters and lift to hear them.
//   - Pinyin: the answer key's pinyin over each box (hidden at first, like the PDF's practice page).
//   - Compare: each row in KaiTi with the same row in the device's print typeface under it, box
//     for box, without pinyin, to learn both shapes.
//   - Boxes per row: 15, 18 or 20, as on Hanzi Grid's 12, 10 and 8.5 mm PDFs.
//   - Sound inside the 稿纸: a tap on a punctuation box or on a row's empty boxes reads that
//     sentence; a tap on a paragraph's yellow indent boxes reads the paragraph, sentence by
//     sentence (no speaker icon: the owner's choice). The sentence being read glows; a tap
//     anywhere stops it.
//   - Translation: each sentence's English under the row where it ends.
// The controls (Pinyin, Compare, Translation, stroke speed, boxes per row) sit in a small panel
// behind one round button in the bottom-right corner, so the passage has the whole screen. The
// button stays put while the page scrolls and lights up while Pinyin, Compare or Translation is on.
// A word list (saved with kind 'wordlist', or one saved before 2026-12-23 that reads as a word
// list) is shown as one card per word instead (js/ui/wordcards.js), with the same gestures,
// sound and controls; a long press on a card's word or tile opens its page from the file.
//   - Parts of speech (2026-12-27): a small box under each word that the passage's own word list,
//     the owner's lists or the HSK 1-3 dictionary labels (longest match, js/core/postags.js),
//     and beside a card's word and tiles. A tap says the term (名词) and writes its characters in
//     the pop-up; a long press opens the word's page. The chip "Parts of speech" (setting
//     passagePos) shows or hides them.
// params: { passageId }
import { h } from '../ui/dom.js';
import { screen, segmented, chip, emptyState, actionSheet, confirm, toast } from '../ui/components.js';
import { push, pop } from '../ui/router.js';
import { saveFile } from '../ui/files.js';
import { showWord } from '../ui/word.js';
import { entryForChar } from '../ui/family.js';
import { wordCardsView } from '../ui/wordcards.js';
import { viewOf, lineEntry, ownLabelled } from '../core/wordcards.js';
import { tagEntries } from '../ui/pos.js';
import { wordClassIndex } from '../data/vocab.js';
import { rowTags, tagText } from '../core/postags.js';
import { gaozhiGrid, boxGestures, strokePopup, CONTROLS_ICON, HOLD_MS } from '../ui/gaozhi.js';
import { speedControl } from '../ui/speed.js';
import { speak, stop as stopSpeech } from '../ui/speech.js';
import * as store from '../data/store.js';
import { readPassage, gaozhiRows, columnsOf, paragraphSentences, sentenceOf, PASSAGE_COLUMNS } from '../core/gaozhi.js';
import { toPassageText } from '../core/grid/passage.js';
import { safeFileName } from '../core/extract.js';
import { debounce } from '../core/util.js';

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

export default async function create(params, ctx = {}) {
  let record = await store.getPassage(params.passageId);
  if (!record) {
    const s = screen({ title: 'Passage', back: { label: ctx.backLabel || 'Passages' }, body: [emptyState({ icon: 'quote', title: 'Passage not found', message: 'It may have been deleted.' })] });
    return { el: s.el, title: 'Passage', missing: true };
  }

  let showPinyin = false;
  let showPos = store.settings().passagePos !== false; // the part-of-speech tags (2026-12-27)
  let index = null; // the word-class index for the tags, loaded after the first render
  let compare = false;
  let translation = false;
  let passage = readPassage(record.rawText, record.name);
  let view = viewOf(record.kind, passage);
  let grid = null;

  const pinyinChip = chip({ label: 'Pinyin', className: 'ps-chip', onTap: () => togglePinyin() });
  const compareChip = chip({ label: 'Compare', className: 'ps-chip', onTap: () => toggleCompare() });
  const translationChip = chip({ label: 'Translation', className: 'ps-chip', onTap: () => toggleTranslation() });
  const posChip = chip({ label: 'Parts of speech', className: 'ps-chip', onTap: () => togglePos() });
  const cols = segmented({
    options: PASSAGE_COLUMNS.map((n) => ({ value: n, label: String(n) })),
    value: columnsOf(store.settings().passageColumns),
    ariaLabel: 'Boxes per row',
    onChange: (n) => store.setSetting('passageColumns', n),
  });
  const speed = speedControl();
  const gridHost = h('div', { class: 'gz-wrap' });

  const s = screen({
    title: record.name || 'Passage',
    largeTitle: false,
    back: { label: ctx.backLabel || 'Passages' },
    actions: [{ icon: 'ellipsis', ariaLabel: 'More', onTap: () => more() }],
    className: 'passage-screen',
    body: [gridHost],
  });

  /* ---------- the corner button and its panel ---------- */

  const panel = h(
    'div',
    { class: 'ps-panel', id: `ps-panel-${record.id}`, role: 'dialog', 'aria-label': 'Passage view', hidden: true },
    h('div', { class: 'ps-chips' }, pinyinChip, compareChip, translationChip, posChip),
    h('div', { class: 'ps-control' }, speed),
    h('div', { class: 'ps-control' }, h('span', { class: 'ps-control-label' }, 'Boxes per row'), cols),
    h('p', { class: 'ps-hint' }),
  );
  const hint = panel.querySelector('.ps-hint');
  const fab = h('button', { type: 'button', class: 'ps-fab', 'aria-label': 'View and stroke speed', 'aria-expanded': 'false', 'aria-controls': panel.id, onClick: () => setPanel(panel.hidden) });
  fab.insertAdjacentHTML('beforeend', CONTROLS_ICON);
  s.el.append(panel, fab);
  function setPanel(open) {
    if (open) popup.hide();
    panel.hidden = !open;
    fab.classList.toggle('open', open);
    fab.setAttribute('aria-expanded', String(open));
  }

  /* ---------- the pop-up, the gestures ---------- */

  const popup = strokePopup(s.el, s.scroll, { avoid: () => fab.getBoundingClientRect() });
  // The boxes from one picked box to another glow while the finger drags.
  const picking = (first, last) => {
    for (const el of gridHost.querySelectorAll('.gz-picked')) el.classList.remove('gz-picked');
    if (!first || !grid) return;
    for (const el of grid.boxesBetween(Number(first.dataset.i), Number(last.dataset.i))) el.classList.add('gz-picked');
  };
  const offGestures = boxGestures(gridHost, {
    onTap: (box) => popup.show(box),
    onPicking: (first, last) => {
      if (first && popup.isOpen()) popup.hide();
      if (first && reading.active) reading.stop();
      picking(first, last);
    },
    onHold: (box) => {
      // A card's word or tile: its page from the file (its own meaning and sentence).
      const found = view === 'cards' && box.dataset.s !== undefined ? lineEntry(passage, Number(box.dataset.s)) : null;
      if (found) showWord(found.entry, { entries: found.entries });
      else openChar(box.dataset.ch);
    },
    onPick: (first, last) => {
      const a = Number(first.dataset.i);
      const b = Number(last.dataset.i);
      reading.start([{ text: grid.textBetween(a, b), boxes: () => grid.boxesBetween(a, b) }]);
    },
  });
  // A tap outside the panel closes it and does nothing else. A tap outside the pop-up and the
  // characters closes the pop-up; so does scrolling the page. A tap anywhere that is not itself
  // a sound box stops the reading.
  let swallow = false;
  const onDown = (e) => {
    swallow = false;
    if (!panel.hidden && !panel.contains(e.target) && !fab.contains(e.target)) {
      setPanel(false);
      swallow = true;
      e.stopPropagation();
      return;
    }
    if (popup.isOpen() && !popup.el.contains(e.target) && !e.target.closest('[data-ch], .pos-tag')) popup.hide();
    // A long press on a part-of-speech tag: the word's page (its click is swallowed).
    const tag = e.target.closest && e.target.closest('.pos-tag');
    clearTimeout(tagHold.timer);
    if (tag && gridHost.contains(tag)) {
      tagHold.at = { x: e.clientX, y: e.clientY };
      tagHold.timer = setTimeout(() => {
        tagHold.timer = 0;
        tagHold.fired = true;
        openTagWord(tag);
      }, HOLD_MS);
    }
    if (reading.active && !e.target.closest('[data-say], [data-para]')) reading.stop();
  };
  const tagHold = { timer: 0, at: null, fired: false };
  const onTagMove = (e) => {
    if (tagHold.timer && tagHold.at && Math.hypot(e.clientX - tagHold.at.x, e.clientY - tagHold.at.y) > 10) {
      clearTimeout(tagHold.timer);
      tagHold.timer = 0;
    }
  };
  const onTagUp = () => {
    clearTimeout(tagHold.timer);
    tagHold.timer = 0;
  };
  function openTagWord(tag) {
    const entry = tagEntries.get(tag);
    if (!entry) return;
    // A card's word or tile (it has its line's index): its page from the file.
    const found = entry.s !== undefined && view === 'cards' ? lineEntry(passage, entry.s) : null;
    if (found) showWord(found.entry, { entries: found.entries });
    else showWord(entry.id ? entry : { ...entry, id: `pos:${entry.word}`, lookup: true }, { entries: [entry] });
  }
  const onClickCapture = (e) => {
    if (tagHold.fired) {
      tagHold.fired = false;
      if (e.target.closest && e.target.closest('.pos-tag')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    if (!swallow) return;
    swallow = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && !panel.hidden) setPanel(false);
  };
  s.el.addEventListener('pointerdown', onDown, true);
  s.el.addEventListener('pointermove', onTagMove, { passive: true });
  s.el.addEventListener('pointerup', onTagUp);
  s.el.addEventListener('pointercancel', onTagUp);
  s.el.addEventListener('click', onClickCapture, true);
  s.el.addEventListener('keydown', onKey);
  let scrollFrom = 0;
  const onScroll = () => {
    if (!popup.isOpen()) scrollFrom = s.scroll.scrollTop;
    else if (Math.abs(s.scroll.scrollTop - scrollFrom) > 24) popup.hide();
  };
  s.scroll.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- the sound inside the 稿纸 ---------- */

  // Reads texts one after the other (each speak() starts when the one before has ended); the
  // boxes of the text being read glow. An item is a sentence's index, or { text, boxes() } (the
  // characters picked by hold-and-drag). stop() ends it. A newer read makes an older one's late
  // "ended" do nothing.
  const itemOf = (x) => (typeof x === 'number' ? { text: sentenceOf(passage, x).text, boxes: () => gridHost.querySelectorAll(`[data-s="${x}"]`) } : x);
  const reading = {
    run: 0,
    active: false,
    para: null,
    glow(item) {
      for (const el of gridHost.querySelectorAll('.gz-speaking')) el.classList.remove('gz-speaking');
      for (const el of gridHost.querySelectorAll('.gz-reading')) el.classList.remove('gz-reading');
      if (item === null) return;
      for (const el of item.boxes()) el.classList.add('gz-speaking');
      if (this.para !== null) for (const el of gridHost.querySelectorAll(`[data-para="${this.para}"]`)) el.classList.add('gz-reading');
    },
    start(indexes, para = null) {
      const id = ++this.run;
      const set = store.settings();
      this.active = true;
      this.para = para;
      const step = (k) => {
        if (id !== this.run) return;
        if (k >= indexes.length) return this.stop(false);
        const item = itemOf(indexes[k]);
        this.glow(item);
        const spoken = speak(item.text, { rate: set.speechRate, voiceURI: set.voiceURI, onEnd: () => step(k + 1) });
        if (!spoken) setTimeout(() => step(k + 1), 0);
      };
      step(0); // the first speak() runs inside the tap, as iOS wants
    },
    stop(silence = true) {
      this.run++;
      this.active = false;
      this.para = null;
      this.glow(null);
      if (silence) stopSpeech();
    },
  };

  // A tap on a punctuation box or on a row's empty boxes: that sentence (again: stop). A tap on a
  // paragraph's indent: the paragraph (again: stop).
  const onSound = (e) => {
    // A part-of-speech tag: say its term (名词) and write its characters in the pop-up.
    const tag = e.target.closest('.pos-tag');
    if (tag && gridHost.contains(tag)) {
      if (reading.active) reading.stop();
      const set = store.settings();
      speak(tag.dataset.posSay || '', { rate: set.speechRate, voiceURI: set.voiceURI });
      popup.show(tag);
      return;
    }
    const target = e.target.closest('[data-say], [data-para]');
    if (!target || !gridHost.contains(target)) return;
    popup.hide();
    if (target.dataset.para !== undefined) {
      const para = Number(target.dataset.para);
      if (reading.active && reading.para === para) return reading.stop();
      reading.start(paragraphSentences(passage, para), para);
    } else {
      const index = Number(target.dataset.say);
      if (reading.active && reading.para === null && target.classList.contains('gz-speaking')) return reading.stop();
      reading.start([index]);
    }
  };
  gridHost.addEventListener('click', onSound);

  /* ---------- the view controls ---------- */

  function setChips() {
    fab.classList.toggle('lit', showPinyin || compare || translation);
    posChip.classList.toggle('selected', showPos);
    posChip.setAttribute('aria-pressed', String(showPos));
    pinyinChip.classList.toggle('selected', showPinyin && !compare);
    pinyinChip.disabled = compare;
    pinyinChip.setAttribute('aria-pressed', String(showPinyin && !compare));
    compareChip.classList.toggle('selected', compare);
    compareChip.setAttribute('aria-pressed', String(compare));
    translationChip.classList.toggle('selected', translation);
    translationChip.setAttribute('aria-pressed', String(translation));
  }

  function toggleTranslation() {
    translation = !translation;
    if (grid) grid.setTranslation(translation);
    setChips();
  }

  function togglePos() {
    showPos = !showPos;
    store.setSetting('passagePos', showPos);
    if (grid && grid.setPos) grid.setPos(showPos);
    if (!showPos) popup.hide();
    setChips();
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
    if (reading.active) reading.stop();
    hint.textContent =
      view === 'cards'
        ? 'Tap a character to see it written. Hold it for its meaning, or hold and drag across characters to hear them. Tap a yellow box, or the empty boxes at the end of a line, to hear that line. Tap a part-of-speech box to hear it and see it written; hold it for the word’s page.'
        : 'Tap a character to see it written. Hold it for its meaning, or hold and drag across characters to hear them. Tap a punctuation box or the end of a row to hear the sentence, the yellow boxes at a paragraph’s start to hear the paragraph. Tap a part-of-speech box to hear it and see it written; hold it for the word’s page (the box shows what your lists say about the word, not how this sentence uses it).';
    gridHost.classList.toggle('wl-host', view === 'cards');
    if (view === 'cards') {
      grid = wordCardsView(passage, { columns, showPinyin, compare, translation, showPos, index });
      gridHost.replaceChildren(grid.el);
      setChips();
      return;
    }
    const rows = gaozhiRows(passage, columns);
    if (!rows.length) {
      // Saved before word lists were recognised: no sentences to lay out, but the text is kept.
      grid = null;
      gridHost.replaceChildren(
        emptyState({
          icon: 'quote',
          title: 'No sentences to lay out',
          message: 'This text may be a word list without example sentences (“= ” lines). It is still saved.',
          action: { label: 'Open the text', onTap: () => push('passage-import', { passageId: record.id }, { modal: true }) },
        }),
      );
      setChips();
      return;
    }
    const tags = index ? rowTags(rows, (i) => tagText(sentenceOf(passage, i).text, index)) : null;
    grid = gaozhiGrid(rows, { columns, showPinyin, compare, translation, showPos, tags, englishOf: (i) => sentenceOf(passage, i).meaning });
    gridHost.replaceChildren(grid.el);
    setChips();
  }

  async function reload() {
    const latest = await store.getPassage(record.id);
    if (!latest) return;
    record = latest;
    passage = readPassage(record.rawText, record.name);
    view = viewOf(record.kind, passage);
    s.setTitle(record.name || 'Passage');
    render();
    loadIndex();
  }

  // The word-class index (the passage's own labels, the owner's lists, the HSK dictionary): the
  // tags appear once it is ready (the page is drawn without them first).
  let indexRun = 0;
  function loadIndex() {
    const id = ++indexRun;
    wordClassIndex(ownLabelled(passage))
      .then((built) => {
        if (id !== indexRun) return;
        index = built;
        if (index.size) render();
      })
      .catch((err) => console.error('Could not load the parts of speech', err));
  }

  async function more() {
    const choice = await actionSheet({
      title: record.name,
      actions: [
        { label: view === 'cards' ? 'Edit word list' : 'Edit passage', value: 'edit' },
        { label: 'Save as .txt file', value: 'export' },
        { label: view === 'cards' ? 'Delete word list' : 'Delete passage', value: 'delete', style: 'destructive' },
      ],
    });
    if (choice === 'edit') push('passage-import', { passageId: record.id }, { modal: true });
    else if (choice === 'export') exportPassage();
    else if (choice === 'delete') {
      const noun = view === 'cards' ? 'word list' : 'passage';
      const ok = await confirm({ title: `Delete “${record.name}”?`, message: `The ${noun} will be removed from this device.`, confirmLabel: 'Delete', destructive: true });
      if (!ok) return;
      await store.deletePassage(record.id);
      toast(view === 'cards' ? 'Word list deleted' : 'Passage deleted', { icon: 'trash', tone: 'red' });
      leave();
    }
  }

  // In Hanzi Grid's passage format, so its Passage tab can open it too. A text without sentences
  // is saved as it was pasted, so nothing of it is missing from the file.
  function exportPassage() {
    const text = passage.sentences.length ? toPassageText(passage) : record.rawText;
    saveFile(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${safeFileName(record.name || 'passage')}.txt`).catch((err) => {
      console.error(err);
      toast('Could not save the file.', { icon: 'xCircle', tone: 'red' });
    });
  }

  const reloadSoon = debounce(() => reload().catch((err) => console.error(err)), 120);
  const unsubscribe = store.onChange(({ store: name, key }) => {
    if (name === 'passages' || name === 'all') reloadSoon();
    else if (name === 'lists') loadIndex();
    else if (name === 'settings' && key === 'passageColumns') render();
  });
  render();
  loadIndex();

  return {
    el: s.el,
    title: record.name || 'Passage',
    onHide: () => {
      popup.hide();
      setPanel(false);
      if (reading.active) reading.stop();
    },
    onDestroy: () => {
      popup.hide();
      if (reading.active) reading.stop();
      gridHost.removeEventListener('click', onSound);
      offGestures();
      s.el.removeEventListener('pointerdown', onDown, true);
      s.el.removeEventListener('pointermove', onTagMove);
      s.el.removeEventListener('pointerup', onTagUp);
      s.el.removeEventListener('pointercancel', onTagUp);
      clearTimeout(tagHold.timer);
      s.el.removeEventListener('click', onClickCapture, true);
      s.el.removeEventListener('keydown', onKey);
      unsubscribe();
    },
  };
}
