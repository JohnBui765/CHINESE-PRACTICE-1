// "Add a passage" / "Edit passage" full-screen modal: paste a passage in Hanzi Grid's passage
// format (or any Chinese text), or open a .txt file, check it, save.
// First the owner chooses what is added (2026-12-23): a Passage (shown on 稿纸) or a Word list
// (word | pinyin | meaning lines with "= " sentences and "> " parts, shown as one card per word).
// The choice is saved with it as `kind` ('passage' or 'wordlist').
// params: {} for a new passage, { passageId } to edit one.
// The reading and the checks are Hanzi Grid's own (js/core/grid/passage.js), so the same text
// gives the same title, sentences and warnings as on Hanzi Grid's Passage tab.
import { h } from '../ui/dom.js';
import { screen, section, button, textArea, textField, emptyState, toast, segmented, toggle } from '../ui/components.js';
import { pop, push } from '../ui/router.js';
import { readText as readClipboard } from '../ui/clipboard.js';
import { pickFile, readTextFile } from '../ui/files.js';
import { keepVisible } from '../ui/viewport.js';
import * as store from '../data/store.js';
import { charSets } from '../data/chars.js';
import { readPassage, checksFor, canSave, countsLabel } from '../core/gaozhi.js';
import { viewOf } from '../core/wordcards.js';
import { uid, debounce } from '../core/util.js';
import { readText } from '../core/extract.js';
import { withIds } from '../core/lists.js';

// A word list added on the Passages tab is also saved as a practice list (setting
// passageSaveList, on by default; asked for on 2026-12-27), with its parts of speech. The list
// remembers the word list it came from (fromPassage), so saving the word list again updates that
// list (its entries keep their ids, so their progress) instead of adding a second one. A list of
// the same name that came from nowhere else is updated too. Returns the list, or null when the
// text has no words.
async function savePracticeList(passageId, name, rawText) {
  const result = readText(rawText, name);
  if (!result.entries.length) return null;
  const lists = await store.getLists();
  const same = lists.find((l) => l.fromPassage === passageId) || lists.find((l) => !l.fromPassage && l.name === name);
  const entries = withIds(result.entries, same ? same.entries || [] : []);
  return store.saveList({ ...(same || { id: uid() }), name, rawText, entries, fromPassage: passageId });
}

const PREVIEW_DELAY = 200;
const DRAFT_DELAY = 250;
const DRAFT_TTL = 24 * 60 * 60 * 1000;
const draftKey = (id) => `chinese-practice-1.passage.draft.${id || 'new'}`;

// A word list in Hanzi Grid's lesson format.
const WORD_LIST_PLACEHOLDER =
  '# Bài 12\n天气 | tiānqì | weather\n= 今天天气怎么样？ | Jīntiān tiānqì zěnmeyàng? | How’s the weather today?\n> 天 | tiān | day; sky\n> 气 | qì | air';
const INTRO = {
  passage: 'Paste the reply to one of Hanzi Grid’s passage prompts, or any Chinese text (each line a paragraph).',
  wordlist: 'Paste or open a word list: “word | pinyin | meaning” lines, each with its “= ” example sentences and its “> ” characters. Each word gets its own card.',
};

// Hanzi Grid's reply format (its prompts' format example).
const PLACEHOLDER =
  '# 我的小猫 | Wǒ de xiǎo māo | My little cat\n1 | 我养了一只小猫。 | Wǒ yǎng le yì zhī xiǎo māo. | I have a little cat.\n1 | 它很喜欢睡觉。 | Tā hěn xǐhuan shuìjiào. | It loves to sleep.\n2 | 下雨的时候，小猫不去外边。 | Xià yǔ de shíhou, xiǎo māo bú qù wàibian. | When it rains, the little cat doesn’t go outside.\n# total: 3';

function readDraft(key) {
  try {
    const draft = JSON.parse(localStorage.getItem(key) || 'null');
    if (!draft || typeof draft.text !== 'string' || !(Date.now() - draft.at < DRAFT_TTL)) return null;
    return draft;
  } catch {
    return null;
  }
}

function writeDraft(key, draft) {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
  } catch {
    /* storage blocked: the screen still works, the draft just is not kept */
  }
}

export default async function create(params) {
  const editing = params.passageId ? await store.getPassage(params.passageId) : null;
  if (params.passageId && !editing) {
    const s = screen({
      title: 'Edit passage',
      largeTitle: false,
      left: [{ label: 'Cancel', onTap: () => pop() }],
      body: [emptyState({ icon: 'quote', title: 'Passage not found', message: 'It may have been deleted.', action: { label: 'Close', onTap: () => pop() } })],
    });
    return { el: s.el, title: 'Edit passage', swipeBack: false, missing: true };
  }
  const sets = await charSets();

  const draftId = draftKey(editing?.id);
  const draft = readDraft(draftId);
  let nameTouched = !!editing || !!draft?.nameTouched;
  let fallbackName = 'Untitled';
  let result = null;
  // What is added: the draft's choice, the saved one, or (saved before the choice existed)
  // what the text reads as.
  let kind =
    draft?.kind ||
    editing?.kind ||
    (editing && viewOf(undefined, readPassage(editing.rawText, editing.name)) === 'cards' ? 'wordlist' : 'passage');
  const savedKind = draft?.kind ? null : kind; // the choice as it was when the screen opened

  const ta = textArea({
    value: draft?.text ?? editing?.rawText ?? '',
    placeholder: PLACEHOLDER,
    rows: 9,
    className: 'imp-text',
    ariaLabel: 'Passage text',
    onInput: () => {
      schedulePreview();
      scheduleDraft();
    },
  });
  ta.addEventListener('focus', () => keepVisible(ta));
  const nameField = textField({
    value: draft?.name ?? editing?.name ?? '',
    placeholder: 'Passage name',
    ariaLabel: 'Passage name',
    onInput: () => {
      nameTouched = true;
      scheduleDraft();
    },
  });

  const kindControl = segmented({
    options: [
      { value: 'passage', label: 'Passage' },
      { value: 'wordlist', label: 'Word list' },
    ],
    value: kind,
    ariaLabel: 'What are you adding?',
    onChange: (v) => setKind(v),
  });
  const intro = h('p', { class: 'imp-notice' }, INTRO[kind]);
  const pasteBtn = button({ label: 'Paste', icon: 'clipboard', variant: 'tinted', onTap: () => paste() });
  const fileBtn = button({ label: 'Open file…', icon: 'upload', variant: 'tinted', onTap: () => openFile() });
  const notices = h('div', { class: 'imp-notices' });
  let saveAsList = store.settings().passageSaveList !== false;
  const listSwitch = toggle({
    checked: saveAsList,
    label: 'Also save as a practice list',
    onChange: (v) => {
      saveAsList = v;
      store.setSetting('passageSaveList', v);
    },
  });
  const listRow = h(
    'div',
    { class: 'pi-savelist', hidden: kind !== 'wordlist' },
    h('div', { class: 'pi-savelist-text' }, h('span', { class: 'pi-savelist-title' }, 'Also save as a practice list'), h('span', { class: 'pi-savelist-sub' }, 'With its parts of speech, in Lists. Saving it again updates the same list.')),
    listSwitch,
  );
  const previewHost = h('div', { class: 'imp-preview' });
  const saveBtn = button({ label: 'Save', size: 'large', block: true, disabled: true, onTap: () => save() });
  const saveLabel = saveBtn.querySelector('span');

  const s = screen({
    title: titleOf(),
    largeTitle: false,
    solidNav: true,
    left: [{ label: 'Cancel', onTap: () => cancel() }],
    body: [
      h('div', { class: 'pi-kind' }, h('span', { class: 'pi-kind-label' }, 'What are you adding?'), kindControl),
      intro,
      h('div', { class: 'imp-actions' }, pasteBtn, fileBtn),
      ta,
      notices,
      listRow,
      h('label', { class: 'imp-label' }, 'Passage name'),
      nameField,
      previewHost,
    ],
    footer: [saveBtn],
  });

  function titleOf() {
    if (kind === 'wordlist') return editing ? 'Edit word list' : 'Add a word list';
    return editing ? 'Edit passage' : 'Add a passage';
  }

  function setKind(v) {
    kind = v === 'wordlist' ? 'wordlist' : 'passage';
    kindControl.setValue(kind);
    intro.textContent = INTRO[kind];
    listRow.hidden = kind !== 'wordlist';
    ta.placeholder = kind === 'wordlist' ? WORD_LIST_PLACEHOLDER : PLACEHOLDER;
    s.setTitle(titleOf());
    preview();
    scheduleDraft();
  }

  /* ---------- preview: Hanzi Grid's check list ---------- */

  const notice = (text, warn = false) => h('p', { class: ['imp-notice', warn && 'warn'] }, text);

  function lineRow({ label, text, pinyin, meaning, warnings = [], errors = [], under = false }) {
    return h(
      'div',
      { class: ['pi-row', under && 'pi-under'] },
      h('div', { class: 'pi-row-head' }, h('span', { class: 'pi-para' }, label), h('span', { class: 'pi-zh kai', lang: 'zh' }, text)),
      pinyin ? h('span', { class: 'pi-py', lang: 'zh-Latn' }, pinyin) : null,
      meaning ? h('span', { class: 'pi-en' }, meaning) : null,
      errors.map((e) => h('span', { class: 'pi-err' }, e)),
      warnings.map((w) => h('span', { class: 'pi-warn' }, w)),
    );
  }

  function preview() {
    const text = ta.value;
    result = text.trim() ? readPassage(text, fallbackName) : null;
    const items = [];
    let rows = [];
    let ok = false;
    if (result) {
      if (!nameTouched) nameField.value = result.name;
      const checks = checksFor(result, sets);
      if (result.continueFrom) items.push(notice(`The AI’s answer is not finished (continue from paragraph ${result.continueFrom}). Type “continue” in the AI chat and paste the next part under this one.`, true));
      if (result.nothing) items.push(notice(`The AI found nothing to copy: ${result.nothing}`, true));
      if (result.echoedExample) items.push(notice('This is the prompt’s own format example, not a reply.', true));
      const asList = result.fromWordList;
      if (kind === 'passage' && asList) {
        items.push(switchNotice('This looks like a word list. As a passage, each of its lines gets its own row of 稿纸.', 'Show it as word cards', 'wordlist'));
      } else if (kind === 'passage' && result.wordList) {
        items.push(notice('This looks like a word list: add it on the Lists tab instead.', true));
      }
      if (kind === 'wordlist' && !asList && result.sentences.length) {
        items.push(switchNotice('This does not read as a word list: it needs “word | pinyin | meaning” lines (with “= ” sentences and “> ” characters).', 'Add it as a passage', 'passage'));
      }
      for (const n of result.notices || []) items.push(notice(n));
      for (const e of checks.errors) items.push(notice(e, true));
      if (result.title) rows.push(lineRow({ label: '#', text: result.title.text, pinyin: result.title.pinyin, meaning: result.title.meaning, ...checks.title }));
      result.sentences.forEach((sentence, i) => {
        const label = !asList ? String(sentence.paragraph) : sentence.kind === 'example' ? '=' : sentence.kind === 'part' ? '>' : '';
        rows.push(lineRow({ label, text: sentence.text, pinyin: sentence.pinyin, meaning: sentence.meaning, under: asList && sentence.kind !== 'word', ...(checks.sentences[i] || {}) }));
      });
      ok = canSave(result, checks).ok && !(kind === 'wordlist' && !asList);
      if (!result.sentences.length && !result.nothing && !result.continueFrom) items.push(notice('No Chinese text found yet.', true));
    }
    notices.replaceChildren(...items);
    const footer = result && result.fromWordList ? 'A word, then its “= ” sentences and its “> ” characters.' : 'The number on the left is the paragraph.';
    previewHost.replaceChildren(rows.length ? section({ header: 'Check', footer, children: [h('div', { class: 'pi-list' }, rows)] }) : null);
    saveBtn.disabled = !ok;
    saveLabel.textContent = ok ? `Save · ${countsLabel(result)}` : 'Save';
  }
  const schedulePreview = debounce(preview, PREVIEW_DELAY);

  // A notice with a button that switches the choice at the top.
  function switchNotice(text, label, to) {
    return h('div', { class: 'imp-notice warn pi-switch' }, h('span', null, text), button({ label, variant: 'tinted', size: 'small', onTap: () => setKind(to) }));
  }

  /* ---------- paste, open file ---------- */

  async function paste() {
    const text = await readClipboard();
    if (text === null) {
      toast('Could not read the clipboard: tap the text box and paste there.', { icon: 'info', tone: 'accent', duration: 3500 });
      ta.focus();
      return;
    }
    if (!text.trim()) {
      toast('The clipboard is empty', { icon: 'info', tone: 'accent' });
      return;
    }
    ta.value = text;
    fallbackName = 'Untitled';
    preview();
    scheduleDraft();
  }

  async function openFile() {
    const file = await pickFile('.txt,text/plain');
    if (!file) return;
    try {
      ta.value = await readTextFile(file);
    } catch (err) {
      console.error(err);
      toast('Could not read that file.', { icon: 'xCircle', tone: 'red' });
      return;
    }
    fallbackName = file.name.replace(/\.[^.]+$/, '') || 'Untitled';
    preview();
    scheduleDraft();
  }

  /* ---------- save, cancel ---------- */

  let left = false;

  async function save() {
    if (saveBtn.disabled) return;
    preview();
    if (saveBtn.disabled || !result) return;
    saveBtn.disabled = true;
    const name = nameField.value.trim() || result.name || 'Untitled';
    const rawText = ta.value;
    try {
      const asList = kind === 'wordlist' && saveAsList;
      if (editing) {
        const latest = (await store.getPassage(editing.id)) || editing;
        await store.savePassage({ ...latest, name, rawText, kind });
        const list = asList ? await savePracticeList(editing.id, name, rawText) : null;
        discardDraft();
        toast(kind === 'wordlist' ? (list ? 'Word list and practice list updated' : 'Word list updated') : 'Passage updated');
        await pop();
      } else {
        const saved = await store.savePassage({ id: uid(), name, rawText, kind });
        const list = asList ? await savePracticeList(saved.id, name, rawText) : null;
        discardDraft();
        toast(kind === 'wordlist' ? (list ? 'Word list saved, also in Lists' : 'Word list saved') : 'Passage saved');
        await pop();
        push('passage', { passageId: saved.id });
      }
    } catch (err) {
      console.error(err);
      saveBtn.disabled = false;
      toast(kind === 'wordlist' ? 'Could not save the word list.' : 'Could not save the passage.', { icon: 'xCircle', tone: 'red' });
    }
  }

  function cancel() {
    discardDraft();
    pop();
  }

  /* ---------- draft ---------- */

  let draftTimer = 0;

  function flushDraft() {
    clearTimeout(draftTimer);
    draftTimer = 0;
    if (left) return;
    const dirty = ta.value !== (editing?.rawText ?? '') || nameField.value !== (editing?.name ?? '') || kind !== savedKind;
    writeDraft(draftId, dirty ? { text: ta.value, name: nameField.value, nameTouched, kind, at: Date.now() } : null);
  }

  function scheduleDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(flushDraft, DRAFT_DELAY);
  }

  function discardDraft() {
    left = true;
    clearTimeout(draftTimer);
    writeDraft(draftId, null);
  }

  ta.placeholder = kind === 'wordlist' ? WORD_LIST_PLACEHOLDER : PLACEHOLDER;
  preview();

  return {
    el: s.el,
    title: titleOf(),
    swipeBack: false,
    onHide: () => flushDraft(),
    onDestroy: () => flushDraft(),
  };
}
