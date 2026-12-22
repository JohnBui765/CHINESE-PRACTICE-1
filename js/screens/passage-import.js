// "Add a passage" / "Edit passage" full-screen modal: paste a passage in Hanzi Grid's passage
// format (or any Chinese text), or open a .txt file, check it, save.
// params: {} for a new passage, { passageId } to edit one.
// The reading and the checks are Hanzi Grid's own (js/core/grid/passage.js), so the same text
// gives the same title, sentences and warnings as on Hanzi Grid's Passage tab.
import { h } from '../ui/dom.js';
import { screen, section, button, textArea, textField, emptyState, toast } from '../ui/components.js';
import { pop, push } from '../ui/router.js';
import { readText as readClipboard } from '../ui/clipboard.js';
import { pickFile, readTextFile } from '../ui/files.js';
import { keepVisible } from '../ui/viewport.js';
import * as store from '../data/store.js';
import { charSets } from '../data/chars.js';
import { readPassage, checksFor, canSave, countsLabel } from '../core/gaozhi.js';
import { uid, debounce } from '../core/util.js';

const PREVIEW_DELAY = 200;
const DRAFT_DELAY = 250;
const DRAFT_TTL = 24 * 60 * 60 * 1000;
const draftKey = (id) => `chinese-practice-1.passage.draft.${id || 'new'}`;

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

  const pasteBtn = button({ label: 'Paste', icon: 'clipboard', variant: 'tinted', onTap: () => paste() });
  const fileBtn = button({ label: 'Open file…', icon: 'upload', variant: 'tinted', onTap: () => openFile() });
  const notices = h('div', { class: 'imp-notices' });
  const previewHost = h('div', { class: 'imp-preview' });
  const saveBtn = button({ label: 'Save', size: 'large', block: true, disabled: true, onTap: () => save() });
  const saveLabel = saveBtn.querySelector('span');

  const s = screen({
    title: editing ? 'Edit passage' : 'Add a passage',
    largeTitle: false,
    solidNav: true,
    left: [{ label: 'Cancel', onTap: () => cancel() }],
    body: [
      h('p', { class: 'imp-notice' }, 'Paste the reply to one of Hanzi Grid’s passage prompts, or any Chinese text (each line a paragraph).'),
      h('div', { class: 'imp-actions' }, pasteBtn, fileBtn),
      ta,
      notices,
      h('label', { class: 'imp-label' }, 'Passage name'),
      nameField,
      previewHost,
    ],
    footer: [saveBtn],
  });

  /* ---------- preview: Hanzi Grid's check list ---------- */

  const notice = (text, warn = false) => h('p', { class: ['imp-notice', warn && 'warn'] }, text);

  function lineRow({ label, text, pinyin, meaning, warnings = [], errors = [] }) {
    return h(
      'div',
      { class: 'pi-row' },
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
      if (result.wordList) items.push(notice('This looks like a word list without example sentences (“= ” lines), so there is nothing to lay out. Add it on the Lists tab instead.', true));
      for (const n of result.notices || []) items.push(notice(n));
      for (const e of checks.errors) items.push(notice(e, true));
      if (result.title) rows.push(lineRow({ label: '#', text: result.title.text, pinyin: result.title.pinyin, meaning: result.title.meaning, ...checks.title }));
      result.sentences.forEach((sentence, i) => {
        rows.push(lineRow({ label: String(sentence.paragraph), text: sentence.text, pinyin: sentence.pinyin, meaning: sentence.meaning, ...(checks.sentences[i] || {}) }));
      });
      ok = canSave(result, checks).ok;
      if (!result.sentences.length && !result.nothing && !result.continueFrom) items.push(notice('No Chinese text found yet.', true));
    }
    notices.replaceChildren(...items);
    previewHost.replaceChildren(rows.length ? section({ header: 'Check', footer: 'The number on the left is the paragraph.', children: [h('div', { class: 'pi-list' }, rows)] }) : null);
    saveBtn.disabled = !ok;
    saveLabel.textContent = ok ? `Save · ${countsLabel(result)}` : 'Save';
  }
  const schedulePreview = debounce(preview, PREVIEW_DELAY);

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
      if (editing) {
        const latest = (await store.getPassage(editing.id)) || editing;
        await store.savePassage({ ...latest, name, rawText });
        discardDraft();
        toast('Passage updated');
        await pop();
      } else {
        const saved = await store.savePassage({ id: uid(), name, rawText });
        discardDraft();
        toast('Passage saved');
        await pop();
        push('passage', { passageId: saved.id });
      }
    } catch (err) {
      console.error(err);
      saveBtn.disabled = false;
      toast('Could not save the passage.', { icon: 'xCircle', tone: 'red' });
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
    const dirty = ta.value !== (editing?.rawText ?? '') || nameField.value !== (editing?.name ?? '');
    writeDraft(draftId, dirty ? { text: ta.value, name: nameField.value, nameTouched, at: Date.now() } : null);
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

  preview();

  return {
    el: s.el,
    title: editing ? 'Edit passage' : 'Add a passage',
    swipeBack: false,
    onHide: () => flushDraft(),
    onDestroy: () => flushDraft(),
  };
}
