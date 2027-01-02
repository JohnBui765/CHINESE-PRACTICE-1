// Import a picture pack (modal): choose the pack's .zip (made by Picture for Learning), see its
// pictures with their Chinese and pinyin, and Add. The pack becomes a practice list on the Lists
// tab; importing the same pack again replaces its pictures and keeps the progress. The English of
// the pack is kept but never shown. params: {}
import { h } from '../ui/dom.js';
import { screen, section, button, toast, emptyState } from '../ui/components.js';
import { pop, push } from '../ui/router.js';
import { pickFile } from '../ui/files.js';
import { pictureEl } from '../ui/picture.js';
import { readPackFile, savePackFile, packList } from '../data/packs.js';
import { strokeChars } from '../data/strokes.js';
import { chineseChars } from '../core/extract.js';
import { vietnameseCount, PackError } from '../core/packs.js';
import { plural } from '../core/util.js';

const sizeLabel = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export default async function create() {
  let parsed = null;
  let saving = false;
  const urls = []; // the preview's own object URLs (the pictures are not saved yet)

  const addBtn = h('button', { type: 'button', class: 'nav-action strong', disabled: true, onClick: () => add() }, 'Add');
  const body = h('div', { class: 'pk' });
  const s = screen({ title: 'Picture pack', largeTitle: false, left: [{ label: 'Cancel', onTap: () => pop() }], actions: [addBtn], body: [body] });

  function start(message = '') {
    parsed = null;
    addBtn.disabled = true;
    body.replaceChildren(
      emptyState({
        icon: 'sparkles',
        title: 'Add a picture pack',
        message: 'Choose a pack’s .zip, exported from Picture for Learning. The pictures stay on this device and come with Chinese, pinyin and Vietnamese (never English).',
        action: { label: 'Choose a .zip', icon: 'plus', onTap: () => choose() },
      }),
      message ? h('div', { class: 'pk-error', role: 'alert' }, message) : null,
    );
  }

  async function choose() {
    const file = await pickFile('.zip,application/zip,application/x-zip-compressed');
    if (!file) return;
    body.replaceChildren(h('div', { class: 'pk-reading' }, 'Reading the pack…'));
    try {
      parsed = await readPackFile(file);
    } catch (err) {
      console.error(err);
      start(err instanceof PackError ? err.message : 'This file could not be read as a picture pack.');
      return;
    }
    await preview();
  }

  async function preview() {
    const { pack, problems, pictures, bytes } = parsed;
    const [old, strokes] = await Promise.all([packList(pack.id), strokeChars()]);
    const noStrokes = pack.items.filter((it) => [...chineseChars(it.zh)].some((c) => !strokes.has(c))).map((it) => it.zh);
    const vi = vietnameseCount(pack);
    const notes = [];
    if (!vi) notes.push('This pack has no Vietnamese, so the pictures come with Chinese and pinyin.');
    else if (vi < pack.items.length) notes.push(`${plural(pack.items.length - vi, 'picture')} without Vietnamese show Chinese and pinyin.`);
    if (noStrokes.length) notes.push(`No stroke order yet for ${noStrokes.join('、')}: Write it leaves ${noStrokes.length === 1 ? 'it' : 'them'} out.`);
    if (old) notes.push(`You imported this pack before (“${old.name}”). Adding it again replaces the pictures and keeps your progress.`);
    notes.push(...problems);

    const tiles = pack.items.map((it) => {
      const p = pictures.get(it.id);
      const url = URL.createObjectURL(new Blob([p.data], { type: p.type }));
      urls.push(url);
      return h(
        'div',
        { class: 'pg-tile' },
        pictureEl(null, { size: 'tile', ref: { key: `preview/${it.id}`, width: it.width, height: it.height, url } }),
        h('span', { class: 'pg-word kai', lang: 'zh' }, it.zh),
        it.pinyin ? h('span', { class: 'pg-py', lang: 'zh-Latn' }, it.pinyin) : null,
        it.vi ? h('span', { class: 'pg-vi', lang: 'vi' }, it.vi) : null,
      );
    });
    const made = pack.made ? ` · made ${pack.made}` : '';
    body.replaceChildren(
      h('div', { class: 'pk-head' }, h('h1', { class: 'pk-title' }, pack.title), h('div', { class: 'pk-sub' }, `${plural(pack.items.length, 'picture')} · ${sizeLabel(bytes)}${made}`)),
      notes.length ? h('div', { class: 'pk-notes' }, notes.map((n) => h('p', null, n))) : null,
      h('div', { class: 'pg-grid pk-grid' }, tiles),
      h('div', { class: 'pk-actions' }, button({ label: old ? 'Replace the pack' : 'Add to my lists', icon: 'plus', size: 'large', block: true, onTap: () => add() }), button({ label: 'Choose another .zip', variant: 'plain', onTap: () => choose() })),
    );
    addBtn.disabled = false;
  }

  async function add() {
    if (!parsed || saving) return;
    saving = true;
    addBtn.disabled = true;
    try {
      const list = await savePackFile(parsed);
      toast(`${plural(parsed.pack.items.length, 'picture')} added`, { icon: 'checkCircle' });
      await pop();
      push('list', { listId: list.id });
    } catch (err) {
      console.error(err);
      saving = false;
      addBtn.disabled = false;
      toast('Could not save the pack. Is the phone’s storage full?', { icon: 'xCircle', tone: 'red', duration: 4000 });
    }
  }

  start();
  return {
    el: s.el,
    title: 'Picture pack',
    swipeBack: false,
    onDestroy() {
      urls.forEach((u) => URL.revokeObjectURL(u));
    },
  };
}
