// App data API on top of IndexedDB: lists, spaced-repetition progress, settings, practice
// history, backup export and import.
// All my web apps share one origin (johnbui765.github.io), so every name this app stores
// things under starts with "chinese-practice-1": the database, the localStorage keys, the
// caches. It never reads or deletes anything with another name.
import * as db from './db.js';
import { strokeLevel } from '../core/speed.js';
import { rereadForPos, POS_VERSION } from '../core/lists.js';

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'system', // 'system' | 'light' | 'dark'
  scope: 'words', // what a list practises: 'words' (words and sentences), 'chars' (the characters under them), 'all'
  reviewLimit: 20, // most cards in one Today review
  autoAdvance: 0, // 0 = off, else seconds after a graded card before the next one comes by itself
  showPrint: true, // show the print (screen) form under the KaiTi form on cards
  writeOutline: false, // writing mode: start every character with a faint outline to trace
  writeHintAfter: 3, // writing mode: show the stroke after this many misses (0 = never)
  writeLeniency: 1, // writing mode: Hanzi Writer leniency (1.5 lenient, 1 normal, 0.7 strict)
  pinyinTones: true, // typed pinyin: the tones must be right (off = letters are enough)
  voiceURI: '', // '' = the best Chinese voice on this device
  speechRate: 0.9, // 0.5 .. 1.2
  autoSpeak: true, // say the word when the answer is shown
  passageColumns: 18, // Passages tab: boxes per row (15, 18 or 20, as on Hanzi Grid's 12, 10 and 8.5 mm PDFs)
  strokeSpeed: 1, // how fast strokes are written everywhere: one of STROKE_LEVELS in js/core/speed.js (0.25× .. 3×)
  passagePos: true, // Passages: show the part-of-speech tags next to the words
  passageSaveList: true, // Passages: a word list added there is also saved as a practice list
  kaiFont: 'kaiti', // the handwriting font: 'kaiti' (Windows' KaiTi, when the device has it) or 'ukai' (the backup)
  pictureLook: 'sticker', // picture packs: 'sticker' (the cut-out with a soft shadow) or 'plain' (on a flat panel, no shadow)
  basics: Object.freeze({ done: [], best: {} }), // Basics lessons: the ids passed (done) and the best quiz score of each ({ right, total })
});

const APP_ID = 'chinese-practice-1';
const BACKUP_VERSION = 1;

/* ---------- change events ---------- */

const listeners = new Set();

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(detail) {
  for (const fn of listeners) {
    try {
      fn(detail);
    } catch (err) {
      console.error(err);
    }
  }
}

/* ---------- lists ---------- */

// A list: { id, name, rawText, entries, createdAt, updatedAt, lastPracticedAt }.
// entries are Hanzi Grid entries (word, depth, pinyin, said, meaning, example...) plus an id.

export async function getLists() {
  const lists = await db.getAll('lists');
  return lists.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function getList(id) {
  if (!id) return null;
  return (await db.get('lists', id)) || null;
}

export async function saveList(list, { touch = true } = {}) {
  const now = Date.now();
  const value = {
    rawText: '',
    entries: [],
    lastPracticedAt: null,
    createdAt: now,
    ...list,
    posVersion: POS_VERSION, // read with the part-of-speech column (upgradeLists)
  };
  if (touch || !value.updatedAt) value.updatedAt = now;
  await db.put('lists', value);
  requestPersistence();
  emit({ store: 'lists', id: value.id });
  return value;
}

// Once per list: a list saved before the part-of-speech column was read is read again from its
// own text (see rereadForPos). Run at start and after a backup is restored. Returns how many
// lists changed.
export async function upgradeLists() {
  let changed = 0;
  for (const list of await db.getAll('lists')) {
    if (list.posVersion === POS_VERSION) continue;
    const entries = rereadForPos(list);
    await db.put('lists', { ...list, ...(entries ? { entries } : {}), posVersion: POS_VERSION });
    if (entries) changed++;
  }
  if (changed) emit({ store: 'lists' });
  return changed;
}

export async function deleteList(id) {
  await db.del('lists', id);
  await db.delWhere('progress', 'listId', id);
  emit({ store: 'lists', id, deleted: true });
}

/* ---------- picture packs ---------- */

// A pack: its checked pack.json (core/packs.js readPack) plus { listId, importedAt, bytes }.
// Its pictures are in the "pictures" store, one record each: { key: 'packId/itemId', packId,
// type, data } (data: an ArrayBuffer, which every browser keeps in IndexedDB). Backups leave the
// pictures out: importing the pack's zip again brings them back.

export const getPacks = () => db.getAll('packs');

export async function getPack(id) {
  if (!id) return null;
  return (await db.get('packs', id)) || null;
}

export async function getPicture(key) {
  return (await db.get('pictures', key)) || null;
}

// Replaces the pack and all its pictures (a pack imported again keeps its list and progress).
export async function savePack(pack, pictures) {
  await db.delWhere('pictures', 'packId', pack.id);
  await db.putMany('pictures', pictures);
  await db.put('packs', pack);
  requestPersistence();
  emit({ store: 'packs', id: pack.id });
  return pack;
}

export async function deletePack(id) {
  if (!id) return;
  await db.delWhere('pictures', 'packId', id);
  await db.del('packs', id);
  emit({ store: 'packs', id, deleted: true });
}

/* ---------- passages (the Passages tab) ---------- */

// A passage: { id, name, rawText, createdAt, updatedAt }. rawText is the text as pasted, in
// Hanzi Grid's passage format (or plain Chinese text); it is read again each time it is shown.

export async function getPassages() {
  const passages = await db.getAll('passages');
  return passages.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function getPassage(id) {
  if (!id) return null;
  return (await db.get('passages', id)) || null;
}

export async function savePassage(passage) {
  const now = Date.now();
  const value = { rawText: '', createdAt: now, ...passage, updatedAt: now };
  await db.put('passages', value);
  requestPersistence();
  emit({ store: 'passages', id: value.id });
  return value;
}

export async function deletePassage(id) {
  await db.del('passages', id);
  emit({ store: 'passages', id, deleted: true });
}

/* ---------- tests (the Tests screen) ---------- */

// A test: the JSON of a test file (js/core/tests.js) plus importedAt. A run: one sitting of a
// test, { id, testId, mode: 'exam' | 'practice', startedAt, updatedAt, finishedAt, at: question
// index, locked: [part indexes], answers: { questionId: answer } } (answers as markQuestion
// takes them).

export async function getTests() {
  return db.getAll('tests');
}

export async function getTest(id) {
  if (!id) return null;
  return (await db.get('tests', id)) || null;
}

// Saves tests read from a file. A test that is already here is replaced (same id): its runs stay.
export async function saveTests(tests) {
  const now = Date.now();
  await db.putMany('tests', tests.map((t) => ({ ...t, importedAt: now })));
  requestPersistence();
  emit({ store: 'tests' });
}

export async function deleteTest(id) {
  await db.del('tests', id);
  await db.delWhere('testRuns', 'testId', id);
  emit({ store: 'tests', id, deleted: true });
}

export async function getRuns(testId) {
  const runs = testId ? await db.getAll('testRuns', { index: 'testId', query: testId }) : await db.getAll('testRuns');
  return runs.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
}

export async function getRun(id) {
  if (!id) return null;
  return (await db.get('testRuns', id)) || null;
}

export async function saveRun(run) {
  const value = { ...run, updatedAt: Date.now() };
  await db.put('testRuns', value);
  requestPersistence();
  emit({ store: 'testRuns', id: value.id, testId: value.testId });
  return value;
}

export async function deleteRun(id) {
  await db.del('testRuns', id);
  emit({ store: 'testRuns', id, deleted: true });
}

/* ---------- progress ---------- */

export async function getProgress(itemIds) {
  const map = new Map();
  if (Array.isArray(itemIds)) {
    const values = await Promise.all(itemIds.map((id) => db.get('progress', id)));
    values.forEach((v) => v && map.set(v.itemId, v));
  } else {
    (await db.getAll('progress')).forEach((v) => map.set(v.itemId, v));
  }
  return map;
}

export async function getProgressForList(listId) {
  const map = new Map();
  (await db.getAll('progress', { index: 'listId', query: listId })).forEach((v) => map.set(v.itemId, v));
  return map;
}

export async function saveProgress(progressArray) {
  if (!progressArray.length) return;
  await db.putMany('progress', progressArray);
  emit({ store: 'progress' });
}

/* ---------- settings ---------- */

let settingsCache = { ...DEFAULT_SETTINGS };

export async function loadSettings() {
  const rows = await db.getAll('settings');
  settingsCache = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    if (key in DEFAULT_SETTINGS) settingsCache[key] = value;
  }
  // The Passages tab's stroke speed became the shared stroke speed (December 2026): the old
  // pick ('slow', 'fast'...) carries over until a new one is saved.
  const old = rows.find((r) => r.key === 'passageSpeed');
  if (old && !rows.some((r) => r.key === 'strokeSpeed')) settingsCache.strokeSpeed = strokeLevel(old.value);
  return { ...settingsCache };
}

export async function getSettings() {
  return { ...settingsCache };
}

// Synchronous read of the cached settings (valid after loadSettings()).
export function settings() {
  return settingsCache;
}

export async function setSetting(key, value) {
  settingsCache = { ...settingsCache, [key]: value };
  await db.put('settings', { key, value });
  emit({ store: 'settings', key, value });
}

/* ---------- history ---------- */

export async function addHistory(entry) {
  const value = { at: Date.now(), listId: null, ...entry };
  delete value.id;
  await db.put('history', value);
  emit({ store: 'history' });
}

export async function getHistory({ listId, limit = 200 } = {}) {
  const rows = listId ? await db.getAll('history', { index: 'listId', query: listId }) : await db.getAll('history');
  return rows.sort((a, b) => b.at - a.at).slice(0, limit);
}

/* ---------- backup ---------- */

export async function exportAll() {
  const [lists, progress, settingsRows, history, passages, tests, testRuns] = await Promise.all([
    db.getAll('lists'),
    db.getAll('progress'),
    db.getAll('settings'),
    db.getAll('history'),
    db.getAll('passages'),
    db.getAll('tests'),
    db.getAll('testRuns'),
  ]);
  return {
    app: APP_ID,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    lists,
    progress,
    settings: Object.fromEntries(settingsRows.map((r) => [r.key, r.value])),
    history: history.map(({ id, ...rest }) => rest),
    passages,
    tests,
    testRuns,
  };
}

export function validateBackup(data) {
  if (!data || typeof data !== 'object' || data.app !== APP_ID) {
    throw new Error('This file is not a Hanzi Drill backup.');
  }
  if (typeof data.version !== 'number' || data.version > BACKUP_VERSION) {
    throw new Error('This backup was made by a newer version of the app.');
  }
  if (!Array.isArray(data.lists)) throw new Error('The backup has no lists.');
  return true;
}

export const isListRecord = (l) => !!l && typeof l.id === 'string' && Array.isArray(l.entries);
export const isPassageRecord = (p) => !!p && typeof p.id === 'string' && typeof p.rawText === 'string';
export const isTestRecord = (t) => !!t && typeof t.id === 'string' && Array.isArray(t.parts);
export const isRunRecord = (r) => !!r && typeof r.id === 'string' && typeof r.testId === 'string';

// mode 'replace' wipes current data first; 'merge' keeps the newer copy of
// each list / progress record and adds history entries that are not present.
export async function importAll(data, { mode = 'merge' } = {}) {
  validateBackup(data);
  const lists = data.lists.filter(isListRecord);
  const progress = (data.progress || []).filter((p) => p && typeof p.itemId === 'string');
  const history = (data.history || []).filter((h) => h && typeof h.at === 'number');
  // Backups made before the Passages tab have no passages: a merge keeps the passages here.
  const passages = (data.passages || []).filter(isPassageRecord);
  // Backups made before the Tests screen have no tests: a merge keeps the tests here.
  const tests = (data.tests || []).filter(isTestRecord);
  const testRuns = (data.testRuns || []).filter(isRunRecord);

  if (mode === 'replace') {
    // One transaction: an interruption never leaves the data half wiped.
    const settingsRows = Object.entries(data.settings || {})
      .filter(([key]) => key in DEFAULT_SETTINGS || key === 'passageSpeed') // passageSpeed: read by loadSettings()
      .map(([key, value]) => ({ key, value }));
    await db.replaceAll({ lists, progress, history: history.map(({ id, ...rest }) => rest), passages, tests, testRuns }, { settings: settingsRows });
    await loadSettings();
  } else {
    const existingLists = new Map((await db.getAll('lists')).map((l) => [l.id, l]));
    const newerLists = lists.filter((l) => !existingLists.has(l.id) || (l.updatedAt || 0) > (existingLists.get(l.id).updatedAt || 0));
    await db.putMany('lists', newerLists);
    const existingPassages = new Map((await db.getAll('passages')).map((p) => [p.id, p]));
    await db.putMany('passages', passages.filter((p) => !existingPassages.has(p.id) || (p.updatedAt || 0) > (existingPassages.get(p.id).updatedAt || 0)));
    const existingTests = new Map((await db.getAll('tests')).map((t) => [t.id, t]));
    await db.putMany('tests', tests.filter((t) => !existingTests.has(t.id) || (t.importedAt || 0) > (existingTests.get(t.id).importedAt || 0)));
    const existingRuns = new Map((await db.getAll('testRuns')).map((r) => [r.id, r]));
    await db.putMany('testRuns', testRuns.filter((r) => !existingRuns.has(r.id) || (r.updatedAt || 0) > (existingRuns.get(r.id).updatedAt || 0)));
    const existingProgress = await getProgress();
    const newerProgress = progress.filter((p) => !existingProgress.has(p.itemId) || (p.last || 0) > (existingProgress.get(p.itemId).last || 0));
    await db.putMany('progress', newerProgress);
    const seen = new Set((await db.getAll('history')).map((h) => `${h.at}|${h.listId}|${h.mode}`));
    await db.putMany(
      'history',
      history.filter((h) => !seen.has(`${h.at}|${h.listId}|${h.mode}`)).map(({ id, ...rest }) => rest),
    );
  }
  await upgradeLists();
  emit({ store: 'all' });
  return { lists: lists.length };
}

/* ---------- storage durability ---------- */

let persistAsked = false;

// Ask once for persistent storage; the answer does not matter.
export async function requestPersistence() {
  if (persistAsked) return;
  persistAsked = true;
  try {
    if (navigator.storage && navigator.storage.persist) await navigator.storage.persist();
  } catch {
    /* not supported */
  }
}

export async function storageStatus() {
  const status = { persistent: false, usage: 0, quota: 0, durable: db.isPersistentStorage() };
  try {
    if (navigator.storage?.persisted) status.persistent = await navigator.storage.persisted();
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      status.usage = est.usage || 0;
      status.quota = est.quota || 0;
    }
  } catch {
    /* not supported */
  }
  return status;
}

export { open as openDatabase, isPersistentStorage } from './db.js';
