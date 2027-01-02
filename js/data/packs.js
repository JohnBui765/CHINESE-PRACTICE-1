// Picture packs on this device: reading a pack's zip, saving it (the pack record, its pictures
// and the practice list it makes), and finding the picture of a word. Pictures live in the
// app's own IndexedDB and are shown through object URLs (URL.createObjectURL), so the service
// worker never fetches them and no cache changes.
import * as store from './store.js';
import { listZip, readZipFile, ZipError } from '../core/zip.js';
import { readPack, packEntries, packLessonText, pictureKey, PackError, MAX_PICTURE_BYTES } from '../core/packs.js';
import { withIds } from '../core/lists.js';
import { uid } from '../core/util.js';

// word -> { packId, itemId, width, height }: the first pack (newest import first) that has it.
let byWord = new Map();
// 'packId/itemId' -> { packId, itemId, width, height }
let byKey = new Map();
let loading = null;
const urls = new Map(); // key -> object URL
const pending = new Map(); // key -> Promise<url | null>

function index(packs) {
  byWord = new Map();
  byKey = new Map();
  for (const pack of [...packs].sort((a, b) => (b.importedAt || 0) - (a.importedAt || 0))) {
    for (const it of pack.items || []) {
      const ref = { packId: pack.id, itemId: it.id, width: it.width, height: it.height, key: pictureKey(pack.id, it.id) };
      byKey.set(ref.key, ref);
      if (!byWord.has(it.zh)) byWord.set(it.zh, ref);
    }
  }
}

// Reads the packs once (at start, and after any change to them).
export function loadPictureIndex() {
  if (!loading) {
    loading = store.getPacks().then(
      (packs) => index(packs),
      (err) => {
        console.error('Could not read the picture packs', err);
        index([]);
      },
    );
  }
  return loading;
}

store.onChange(({ store: name, id }) => {
  if (name !== 'packs' && name !== 'all') return;
  // A pack imported again or deleted: its old pictures go.
  for (const [key, url] of urls) {
    if (!id || key.startsWith(`${id}/`)) {
      URL.revokeObjectURL(url);
      urls.delete(key);
    }
  }
  loading = null;
  loadPictureIndex();
});

// The picture of an entry: its own (a pack's list), else any pack's picture of the same word.
// Synchronous: valid once loadPictureIndex() has finished. -> ref or null.
export function pictureOf(entry) {
  if (!entry) return null;
  if (entry.pack && entry.picture) {
    const own = byKey.get(pictureKey(entry.pack, entry.picture));
    if (own) return own;
  }
  return (Number(entry.depth) || 0) === 0 ? byWord.get(entry.word) || null : null;
}

export const hasPicture = (entry) => !!pictureOf(entry);

// The object URL of a picture (made once). -> Promise<string | null>
export function pictureUrl(ref) {
  if (!ref) return Promise.resolve(null);
  if (urls.has(ref.key)) return Promise.resolve(urls.get(ref.key));
  if (pending.has(ref.key)) return pending.get(ref.key);
  const p = store
    .getPicture(ref.key)
    .then((rec) => {
      if (!rec || !rec.data) return null;
      const url = URL.createObjectURL(new Blob([rec.data], { type: rec.type || 'image/webp' }));
      urls.set(ref.key, url);
      return url;
    })
    .catch((err) => {
      console.error('Could not read a picture', err);
      return null;
    })
    .finally(() => pending.delete(ref.key));
  pending.set(ref.key, p);
  return p;
}

// The URL if it is ready now (after preloadPictures), else null.
export const pictureUrlNow = (ref) => (ref ? urls.get(ref.key) || null : null);

// Makes the URLs of these entries' pictures ready, so a practice card shows them at once.
export async function preloadPictures(entries) {
  await loadPictureIndex();
  await Promise.all(entries.map((e) => pictureUrl(pictureOf(e))));
}

/* ---------- importing a pack ---------- */

// Reads a pack's .zip (a File or an ArrayBuffer). -> { pack, problems, pictures: Map(itemId ->
// { type, data }), bytes } where bytes counts the pictures kept. The masters/ PNGs are not read.
export async function readPackFile(file) {
  const buffer = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  let files;
  try {
    files = listZip(buffer);
  } catch (err) {
    if (err instanceof ZipError) throw new PackError(err.message);
    throw err;
  }
  // pack.json at the root, or in one folder when the zip was made from a folder.
  const json = files.find((f) => f.name === 'pack.json') || files.find((f) => /^[^/]+\/pack\.json$/.test(f.name));
  if (!json) throw new PackError('This zip has no pack.json: it is not a picture pack. Export the pack again from Picture for Learning.');
  const prefix = json.name.slice(0, json.name.length - 'pack.json'.length);
  const byName = new Map(files.filter((f) => f.name.startsWith(prefix)).map((f) => [f.name.slice(prefix.length), f]));
  const raw = new TextDecoder('utf-8').decode(await readZipFile(buffer, json));
  const { pack, problems } = readPack(raw, [...byName.keys()]);
  const pictures = new Map();
  let bytes = 0;
  const kept = [];
  for (const it of pack.items) {
    const f = byName.get(it.file);
    if (f.size > MAX_PICTURE_BYTES) {
      problems.push(`${it.zh}: its picture is too large. Left out.`);
      continue;
    }
    const data = await readZipFile(buffer, f);
    pictures.set(it.id, { type: it.type, data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) });
    bytes += data.byteLength;
    kept.push(it);
  }
  if (!kept.length) throw new PackError('None of the pictures in this pack could be used.');
  pack.items = kept;
  return { pack, problems, pictures, bytes };
}

// The list a pack made, if there is one.
export async function packList(packId) {
  const lists = await store.getLists();
  return lists.find((l) => l.fromPack === packId) || null;
}

// Saves a pack read by readPackFile and makes (or updates) its practice list. Importing the same
// pack again (the same id) replaces the pictures and keeps the list's progress: entries with the
// same word keep their ids. -> the list.
export async function savePackFile({ pack, pictures, bytes }) {
  const old = await packList(pack.id);
  const entries = withIds(packEntries(pack), old?.entries || []);
  const list = await store.saveList({
    ...(old || { id: uid() }),
    name: pack.title,
    rawText: packLessonText(pack, entries),
    entries,
    fromPack: pack.id,
  });
  const records = [...pictures].map(([itemId, p]) => ({ key: pictureKey(pack.id, itemId), packId: pack.id, type: p.type, data: p.data }));
  await store.savePack({ ...pack, listId: list.id, bytes, importedAt: Date.now() }, records);
  await loadPictureIndex();
  return list;
}
