// Picture packs: the zip reader, checking pack.json, saving a pack as a practice list, finding
// pictures, and the five picture exercises' cards. tests/fixtures/mini.pack.zip holds 4 small
// made-up pictures (stored, as Picture for Learning writes them); mini-deflated.pack.zip is the
// same pack compressed (as a computer's "Compress" makes it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { listZip, readZipFile, ZipError } from '../../js/core/zip.js';
import { readPack, packEntries, packLessonText, keepPackFields, pictureOptions, PackError, vietnameseCount } from '../../js/core/packs.js';
import { readText } from '../../js/core/extract.js';
import { withIds } from '../../js/core/lists.js';
import * as store from '../../js/data/store.js';
import { readPackFile, savePackFile, pictureOf, hasPicture, pictureUrl, loadPictureIndex, packList } from '../../js/data/packs.js';
import { buildCards, createSession, answer, MODES, PIC_BOARD_MAX } from '../../js/screens/practice/session.js';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const fixture = (name) => readFile(new URL(`../fixtures/${name}`, import.meta.url)).then((b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('zip: lists and reads stored and deflated files alike', async () => {
  for (const name of ['mini.pack.zip', 'mini-deflated.pack.zip']) {
    const buf = await fixture(name);
    const files = listZip(buf);
    assert.deepEqual(files.map((f) => f.name).sort(), ['images/fire.png', 'images/mountain.png', 'images/red-panda.png', 'images/water.png', 'pack.json']);
    const json = JSON.parse(new TextDecoder().decode(await readZipFile(buf, files.find((f) => f.name === 'pack.json'))));
    assert.equal(json.id, 'mini-test', name);
    const png = await readZipFile(buf, files.find((f) => f.name === 'images/fire.png'));
    assert.deepEqual([...png.slice(1, 4)], [0x50, 0x4e, 0x47], `${name}: a PNG comes out`);
  }
});

test('zip: not a zip, or cut short, is a clear error', async () => {
  assert.throws(() => listZip(new TextEncoder().encode('hello, this is not a zip file at all').buffer), ZipError);
  const buf = await fixture('mini.pack.zip');
  assert.throws(() => listZip(buf.slice(0, 600)), ZipError);
});

test('readPack: keeps the good items, says why the others were left out', async () => {
  const buf = await fixture('mini.pack.zip');
  const names = listZip(buf).map((f) => f.name);
  const json = new TextDecoder().decode(await readZipFile(buf, listZip(buf).find((f) => f.name === 'pack.json')));
  const { pack, problems } = readPack(json, names);
  assert.deepEqual(pack.items.map((it) => it.zh), ['山', '水', '火', '小熊猫']);
  assert.equal(problems.length, 2, problems.join(' / '));
  assert.ok(problems.some((p) => p.startsWith('鬼')), 'its picture is missing');
  assert.ok(problems.some((p) => p.startsWith('水 comes twice')));
  assert.equal(pack.items[3].vi, 'gấu trúc đỏ');
  assert.equal(pack.items[1].vi, '', 'no vi: empty');
  assert.equal(pack.items[0].en, 'mountain', 'English is kept');
  assert.equal(vietnameseCount(pack), 3);
});

test('readPack: refuses a newer format, a missing id, no items', () => {
  assert.throws(() => readPack({ format: 2, id: 'x', items: [] }), /newer/);
  assert.throws(() => readPack({ format: 1, items: [{}] }), PackError);
  assert.throws(() => readPack({ format: 1, id: 'x', items: [] }), /no pictures/);
  assert.throws(() => readPack('not json'), /JSON/);
});

test('the entries: word = Chinese, meaning = Vietnamese, never English; the text reads back', async () => {
  const { pack } = readPack(
    { format: 1, id: 'p', title: 'P', items: [{ id: 'panda', en: 'panda', zh: '熊猫', pinyin: 'xióngmāo', vi: 'gấu trúc', file: 'images/panda.webp' }, { id: 'tiger', en: 'tiger', zh: '老虎', pinyin: 'lǎohǔ', file: 'images/tiger.webp' }] },
    ['images/panda.webp', 'images/tiger.webp'],
  );
  const entries = packEntries(pack);
  assert.deepEqual(entries.map((e) => [e.word, e.pinyin, e.meaning, e.pack, e.picture]), [
    ['熊猫', 'xióngmāo', 'gấu trúc', 'p', 'panda'],
    ['老虎', 'lǎohǔ', '', 'p', 'tiger'],
  ]);
  const text = packLessonText(pack);
  assert.ok(!/panda|tiger/.test(text), 'no English in the list text');
  const reread = readText(text, 'x').entries;
  assert.deepEqual(reread.map((e) => [e.word, e.pinyin, e.meaning]), [['熊猫', 'xióngmāo', 'gấu trúc'], ['老虎', 'lǎohǔ', '']]);
  // Edit list: the entries read again get their pictures back.
  const old = withIds(entries);
  const edited = keepPackFields(withIds(reread, old), old, pack);
  assert.deepEqual(edited.map((e) => [e.id, e.picture]), old.map((e) => [e.id, e.picture]));
});

test('pictureOptions: up to 4, the right one among them, words with pictures only, confusable first', () => {
  const es = ['熊猫', '小熊猫', '浣熊', '老虎', '狐狸', '狼'].map((w, i) => ({ id: `e${i}`, word: w, depth: 0 }));
  const ids = pictureOptions(es, es[0], { rng: seeded(3) });
  assert.equal(ids.length, 4);
  assert.ok(ids.includes('e0'));
  assert.ok(ids.includes('e1') && ids.includes('e2'), 'the two other 熊 words');
  assert.equal(pictureOptions(es, es[3], { hasPicture: (e) => e.id === 'e3' }), null, 'nothing else has a picture');
});

test('saving a pack: a list, its pictures, and importing again keeps the ids (the progress)', async () => {
  const parsed = await readPackFile(await fixture('mini-deflated.pack.zip'));
  assert.equal(parsed.pack.items.length, 4);
  const list = await savePackFile(parsed);
  assert.equal(list.fromPack, 'mini-test');
  assert.equal(list.name, 'Mini test');
  assert.deepEqual(list.entries.map((e) => e.word), ['山', '水', '火', '小熊猫']);
  await loadPictureIndex();
  assert.ok(hasPicture(list.entries[0]));
  assert.ok(hasPicture({ word: '火', depth: 0 }), 'any list’s 火 shows the picture');
  assert.equal(hasPicture({ word: '火', depth: 1 }), false, 'a character under a word does not');
  const url = await pictureUrl(pictureOf(list.entries[2]));
  assert.match(url, /^blob:/);

  const again = await savePackFile(await readPackFile(await fixture('mini.pack.zip')));
  assert.equal(again.id, list.id, 'the same list');
  assert.deepEqual(again.entries.map((e) => e.id), list.entries.map((e) => e.id), 'ids kept');
  assert.equal((await store.getLists()).filter((l) => l.fromPack === 'mini-test').length, 1);
  assert.equal((await packList('mini-test')).id, list.id);
});

test('the five picture exercises make their cards; a board grades each entry', async () => {
  const list = await packList('mini-test');
  assert.ok(Object.values(MODES).filter((m) => m.picture).length === 5);
  const rng = seeded(11);
  const picCards = buildCards(list, 'picCards', { rng });
  assert.equal(picCards.length, 4);
  assert.ok(picCards.every((c) => c.dir === 'word' || c.dir === 'picture'));
  const listen = buildCards(list, 'listen', { rng });
  assert.equal(listen.length, 4);
  assert.ok(listen.every((c) => c.options.length === 4 && c.options.includes(c.itemId)));
  const choose = buildCards(list, 'picChoose', { rng });
  assert.equal(choose.length, 4);
  const boards = buildCards(list, 'picMatch', { rng });
  assert.equal(boards.length, 1);
  assert.ok(boards[0].itemIds.length <= PIC_BOARD_MAX);
  const write = buildCards(list, 'picWrite', { rng, strokeChars: new Set(['山', '水', '火']) });
  assert.deepEqual(write.map((c) => c.chars.join('')).sort(), ['山', '水', '火'].sort(), '小熊猫 needs 熊 and 猫 data');

  const session = createSession({ mode: 'picMatch', listId: list.id, cards: boards });
  answer(session, { correct: false, items: boards[0].itemIds.map((id, i) => ({ itemId: id, correct: i > 0 })) });
  assert.equal(Object.keys(session.outcomes).length, 4);
  assert.equal(session.queue.length, 2, 'the missed one comes back on a retry board');
});

test('a list without pictures has no picture cards', () => {
  const list = { id: 'l', entries: withIds(readText('国 | guó | country\n家 | jiā | home', 'x').entries) };
  for (const mode of ['picCards', 'listen', 'picChoose', 'picMatch', 'picWrite']) assert.equal(buildCards(list, mode, { strokeChars: new Set(['国', '家']) }).length, 0, mode);
});
