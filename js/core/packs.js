// Picture packs (made by the owner's app Picture for Learning, format 1: PACK-FORMAT.md in that
// repo): checking a pack's pack.json, and turning its items into the entries of a practice list.
// A pack is pack.json + images/<id>.webp (or .png from Safari), with optional masters/ PNGs
// that this app does not need. Each item has id, en, zh, pinyin and, optionally, vi.
// The English (`en`) is kept in the pack record but never shown: the pictures are practised
// with Chinese, pinyin and Vietnamese only. No browser APIs.
import { chineseChars, toLessonText } from './extract.js';
import { shuffle } from './util.js';

export const PACK_FORMAT = 1;
export const MAX_ITEMS = 300;
export const MAX_PICTURE_BYTES = 4 * 1024 * 1024;
const PICTURE_TYPES = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

const text = (v) => (typeof v === 'string' ? v.normalize('NFC').trim() : '');
// A column of the lesson format must not hold "|" or a line break.
const cell = (v) => text(v).replace(/[|｜\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

export const pictureType = (name) => PICTURE_TYPES[String(name).split('.').pop().toLowerCase()] || '';

export class PackError extends Error {}

// Checks pack.json. `names`: the file names in the zip. -> { pack, problems }, where pack is
// { id, title, made, app, look, items: [{ id, zh, pinyin, vi, en, file, width, height, type }] }
// and problems are plain sentences about items that were left out. Throws PackError when the
// whole pack cannot be used.
export function readPack(json, names = []) {
  let data = json;
  if (typeof json === 'string') {
    try {
      data = JSON.parse(json.replace(/^\uFEFF/, ''));
    } catch {
      throw new PackError('pack.json could not be read: it is not valid JSON.');
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new PackError('pack.json is not a picture pack.');
  if (data.format !== PACK_FORMAT) {
    if (typeof data.format === 'number' && data.format > PACK_FORMAT) throw new PackError('This pack was made by a newer Picture for Learning. Update Hanzi Drill, then import it again.');
    throw new PackError('This is not a picture pack from Picture for Learning (no "format": 1).');
  }
  const id = text(data.id).toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new PackError('This pack has no id.');
  if (!Array.isArray(data.items) || !data.items.length) throw new PackError('This pack has no pictures.');
  if (data.items.length > MAX_ITEMS) throw new PackError(`This pack has ${data.items.length} pictures; at most ${MAX_ITEMS} can be imported.`);

  const files = new Set(names);
  const problems = [];
  const items = [];
  const seenIds = new Set();
  const seenWords = new Set();
  for (const raw of data.items) {
    if (!raw || typeof raw !== 'object') continue;
    const itemId = text(raw.id);
    const zh = cell(raw.zh);
    const file = text(raw.file).replace(/\\/g, '/').replace(/^\.\//, '');
    const label = zh || itemId || 'An item';
    if (!itemId || seenIds.has(itemId)) {
      problems.push(`${label}: no id, or the id comes twice. Left out.`);
      continue;
    }
    if (!chineseChars(zh)) {
      problems.push(`${itemId}: no Chinese. Left out.`);
      continue;
    }
    if (seenWords.has(zh)) {
      problems.push(`${zh} comes twice; the first picture is kept.`);
      continue;
    }
    if (!file || !files.has(file) || !pictureType(file)) {
      problems.push(`${zh}: its picture is missing from the zip. Left out.`);
      continue;
    }
    seenIds.add(itemId);
    seenWords.add(zh);
    items.push({
      id: itemId,
      zh,
      pinyin: cell(raw.pinyin),
      vi: cell(raw.vi),
      en: cell(raw.en), // kept, never shown
      file,
      type: pictureType(file),
      width: Number(raw.width) > 0 ? Math.round(Number(raw.width)) : 0,
      height: Number(raw.height) > 0 ? Math.round(Number(raw.height)) : 0,
    });
  }
  if (!items.length) throw new PackError('None of the pictures in this pack could be used.');
  const look = data.look && typeof data.look === 'object' ? { border: text(data.look.border) || 'medium', shadow: !!data.look.shadow } : { border: 'medium', shadow: false };
  return {
    pack: { id, title: cell(data.title) || id, made: text(data.made), app: text(data.app), look, items },
    problems,
  };
}

// How many items have Vietnamese.
export const vietnameseCount = (pack) => pack.items.filter((it) => it.vi).length;

// The entries of the practice list a pack makes, in the pack's order: word = zh, pinyin, meaning =
// Vietnamese (empty when the pack has none). `pack` and `picture` say where the picture is.
export function packEntries(pack) {
  return pack.items.map((it) => ({
    word: it.zh,
    pinyin: it.pinyin,
    said: '',
    meaning: it.vi,
    page: null,
    unsure: false,
    compare: null,
    other: '',
    depth: 0,
    pack: pack.id,
    picture: it.id,
  }));
}

// The list's own text (shown by Edit list, saved as .txt).
export const packLessonText = (pack, entries = packEntries(pack)) => toLessonText(pack.title, entries);

// After Edit list: the entries read from the text again lose `pack` and `picture`; an entry that
// kept its id (the same word, see withIds) gets them back, and so does one whose word the pack has.
export function keepPackFields(entries, oldEntries = [], pack = null) {
  const byId = new Map(oldEntries.filter((e) => e && e.pack).map((e) => [e.id, e]));
  const byWord = new Map((pack?.items || []).map((it) => [it.zh, it.id]));
  return entries.map((e) => {
    const old = byId.get(e.id);
    if (old) return { ...e, pack: old.pack, picture: old.picture };
    if (pack && (Number(e.depth) || 0) === 0 && byWord.has(e.word)) return { ...e, pack: pack.id, picture: byWord.get(e.word) };
    return e;
  });
}

// "packId/itemId": the key of a picture in the pictures store.
export const pictureKey = (packId, itemId) => `${packId}/${itemId}`;

// Other entries with pictures for "Hear it, tap the picture" and the picture quizzes: the
// confusable ones first (a shared character, the same length, as Pick the characters does).
// -> ids with the right one at a random place, or null when fewer than 2 can be shown.
export function pictureOptions(entries, entry, { count = 4, rng = Math.random, hasPicture = () => true } = {}) {
  const word = chineseChars(entry?.word || '');
  if (!word) return null;
  const seen = new Set([word]);
  const pool = [];
  for (const e of entries) {
    if (!e || e.id === entry.id || !hasPicture(e)) continue;
    const w = chineseChars(e.word || '');
    if (!w || seen.has(w)) continue;
    seen.add(w);
    pool.push(e);
  }
  if (!pool.length) return null;
  const chars = new Set(word);
  const score = (e) => {
    const cs = [...chineseChars(e.word)];
    return (cs.some((c) => chars.has(c)) ? 2 : 0) + (cs.length === word.length ? 1 : 0);
  };
  const ranked = shuffle(pool, rng).sort((a, b) => score(b) - score(a));
  return shuffle([entry, ...ranked.slice(0, count - 1)], rng).map((e) => e.id);
}
