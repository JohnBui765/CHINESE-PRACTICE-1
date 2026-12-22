// The Families data (data/parts/parts.json, built by tools/make-parts.mjs) and js/core/parts.js:
// reading animCJK's decompositions, the blue-pinyin rule, the family trees and the search.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  parseAcjk, packStrokes, unpackStrokes, rhyme, sameRhyme, familyKey, keyGlyph, charRecord, childrenIndex, familyTree, hskChildCount, searchFamilies,
} from '../../js/core/parts.js';
import { readHsk } from '../../js/core/hsk.js';
import { chineseChars } from '../../js/core/extract.js';

const root = new URL('../../', import.meta.url);
const text = (rel) => readFile(new URL(rel, root), 'utf8');

const raw = JSON.parse(await text('data/parts/parts.json'));
const chars = new Map(Object.entries(raw.chars).map(([ch, r]) => [ch, charRecord(r)]));
const index = childrenIndex(chars);
const radicals = raw.radicals.map(([group, form, key, zh, zhPinyin, english, kangxi, vietnamese]) => ({ group, form, key, zh, zhPinyin, english, kangxi, vietnamese }));
const data = { chars, index, radicals };
const partOf = (ch, key) => chars.get(ch).parts.find((p) => p.key === key);

test('parseAcjk: direct parts and the strokes each one owns', () => {
  // 院 = 阝 (strokes 0-1) + 完 (2-8); 完 is itself 宀 + 元, but only the direct parts count.
  const yuan = parseAcjk('院⿰阝.2完⿱宀3元4');
  assert.equal(yuan.total, 9);
  assert.deepEqual(yuan.parts.map((p) => [p.part, packStrokes(p.strokes), p.pos]), [['阝', '0-1', 'L'], ['完', '2-8', 'R']]);
  // A part split in two (可: 丁 written around 口): its strokes are not in one run.
  const ke = parseAcjk('可⿹丁:1口.3丁:1');
  assert.equal(ke.total, 5);
  assert.deepEqual(ke.parts.map((p) => [p.part, packStrokes(p.strokes)]), [['丁', '0,4'], ['口', '1-3']]);
  // A character with no decomposition.
  assert.deepEqual(parseAcjk('一1').parts, []);
  assert.equal(parseAcjk('一1').total, 1);
  assert.equal(parseAcjk(''), null);
});

test('packStrokes and unpackStrokes', () => {
  assert.equal(packStrokes([0, 1, 2, 7]), '0-2,7');
  assert.equal(packStrokes([4]), '4');
  assert.deepEqual(unpackStrokes('0-2,7'), [0, 1, 2, 7]);
  assert.deepEqual(unpackStrokes(''), []);
  assert.deepEqual(unpackStrokes(packStrokes([0, 4, 5, 6, 9])), [0, 4, 5, 6, 9]);
});

test('the blue-pinyin rule: the rhyme is kept (tone and glide ignored)', () => {
  assert.equal(rhyme('wán'), 'an');
  assert.equal(rhyme('yuán'), 'an', 'the glide ü is dropped');
  assert.equal(rhyme('xué'), 'ê');
  assert.ok(sameRhyme('yuán', 'wán'), '元 → 完');
  assert.ok(sameRhyme('yuán', 'yuàn'), '元 → 院');
  assert.ok(sameRhyme('mén', 'wèn'), '门 → 问');
  assert.ok(sameRhyme('qīng', 'qǐng'), '青 → 请');
  assert.ok(sameRhyme('qīng', 'jìng'), '青 → 静');
  assert.ok(!sameRhyme('bái', 'pà'), '白 → 怕: the rhyme changed');
  assert.ok(!sameRhyme('kě', 'ā'), '可 → 阿: the rhyme changed');
  assert.ok(!sameRhyme('lǜ', 'lù'), 'ü after l is not u');
  assert.ok(sameRhyme('lǜ', 'qù'), 'qu is written for qü');
  assert.ok(sameRhyme('jú', 'yǔ'), 'ju and yu: the same ü');
  assert.ok(!sameRhyme('xué', 'kě'), 'üe is not e');
  assert.ok(sameRhyme('liù', 'yǒu'), 'iu = iou');
});

test('familyKey and keyGlyph: 阝 on the left (mound) and on the right (city)', () => {
  assert.equal(familyKey('阝', 'L'), '阝L');
  assert.equal(familyKey('阝', 'R'), '阝R');
  assert.equal(familyKey('木', 'L'), '木');
  assert.equal(keyGlyph('阝L'), '阝');
  assert.equal(keyGlyph('见'), '见');
  assert.equal(partOf('院', '阝L').pos, 'L');
  assert.equal(partOf('都', '阝R').pos, 'R');
});

test('parts.json: every common character, with parts inside its strokes', async () => {
  const common = (await text('data/common3500.txt')).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  assert.equal(chars.size, 3502, 'the 3,500 and the two HSK characters outside them');
  for (const ch of [...common, '嗯', '粽']) assert.ok(chars.has(ch), `${ch} is in parts.json`);
  const shared = []; // a stroke two parts share (animCJK's "::"): 升 里 重
  for (const [ch, r] of chars) {
    assert.ok(r.count > 0, `${ch} has strokes`);
    const used = new Set();
    for (const p of r.parts) {
      assert.ok(p.strokes.length >= 2, `${ch}: ${p.part} has 2 strokes or more`);
      for (const i of p.strokes) {
        assert.ok(i >= 0 && i < r.count, `${ch}: stroke ${i} of ${p.part} is inside its ${r.count}`);
        if (used.has(i) && !shared.includes(ch)) shared.push(ch);
        used.add(i);
      }
      assert.ok(['', 'm', 's', 'b', 'x'].includes(p.role), `${ch}: role ${p.role}`);
    }
  }
  assert.deepEqual(shared.sort(), [...'升里重'].sort());
});

test('parts.json: the HSK levels are those of the HSK files', async () => {
  const lowest = new Map();
  for (const level of [1, 2, 3, 4, 5, 6]) {
    for (const e of readHsk(await text(`data/hsk/hsk${level}.txt`), level)) {
      for (const ch of chineseChars(e.word)) if (!lowest.has(ch) || lowest.get(ch) > level) lowest.set(ch, level);
    }
  }
  for (const [ch, r] of chars) assert.equal(r.level, lowest.get(ch) || 0, `${ch}: level`);
  assert.equal(chars.get('院').level, 1);
  assert.equal(chars.get('怕').level, 3);
  assert.equal(chars.get('嗯').level, 4);
  assert.equal(chars.get('粽').level, 6);
});

test('the owner maps: every checked link is there, blue only where the rule says', () => {
  assert.equal(raw.maps, '子见白可元门青交马木');
  for (const [parent, kids] of Object.entries(raw.checked)) {
    for (const kid of kids) assert.ok(chars.get(kid).parts.some((p) => keyGlyph(p.key) === parent), `${kid} is built on ${parent}`);
  }
  const node = (key, ch) => {
    const find = (list) => list.flatMap((n) => [n, ...find(n.children)]);
    return find(familyTree(chars, index, key).children).find((n) => n.char === ch);
  };
  assert.equal(node('元', '完').blue, true);
  assert.equal(node('元', '院').blue, true, '院 under 完 keeps the rhyme');
  assert.equal(node('青', '请').blue, true);
  assert.equal(node('门', '问').blue, true);
  assert.equal(node('白', '怕').blue, false, '怕: 白 is the sound part but the rhyme changed');
  assert.equal(node('白', '怕').soundChanged, true);
  assert.equal(node('可', '阿').blue, false, '阿: the rhyme changed');
  assert.equal(node('可', '哥').role, 's', 'the hand fix: 哥 takes its sound from 可');
  assert.equal(node('见', '现').role, 'b');
});

test('look-alikes are left out: 米 is not in the 木 family', () => {
  assert.ok(!(index.get('木') || []).includes('米'));
  assert.ok((index.get('木') || []).includes('本'));
  assert.ok((index.get('木') || []).includes('机'));
});

test('familyTree: simplest first, a chain below its character, each character once', () => {
  const t = familyTree(chars, index, '元');
  assert.deepEqual(t.children.map((n) => n.char), ['玩', '完', '远', '园', '顽'], 'HSK 1 first, 顽 (HSK 6) last');
  const wan = t.children.find((n) => n.char === '完');
  assert.deepEqual(wan.children.map((n) => n.char), ['院']);
  assert.deepEqual(wan.inherited, [3, 4, 5, 6], '完 inherits 元 as its last four strokes');
  for (const n of t.beyond) assert.equal(n.level, 0);
  const all = [];
  const walk = (list) => list.forEach((n) => (all.push(n.char), walk(n.children)));
  walk(familyTree(chars, index, '木').children);
  assert.equal(new Set(all).size, all.length, 'no character twice');
  assert.equal(hskChildCount(chars, index, '元'), 5);
});

test('searchFamilies: by character, side-part name, English, pinyin, Vietnamese, Kangxi number', () => {
  assert.deepEqual(searchFamilies(data, '请'), ['讠', '青']);
  assert.deepEqual(searchFamilies(data, '院').slice(0, 2), ['阝L', '完']);
  assert.ok(searchFamilies(data, '阝').includes('阝L') && searchFamilies(data, '阝').includes('阝R'));
  assert.equal(searchFamilies(data, 'water')[0], '氵');
  assert.equal(searchFamilies(data, 'sandianshui')[0], '氵');
  assert.equal(searchFamilies(data, 'san dian shui')[0], '氵');
  assert.equal(searchFamilies(data, 'ba cham thuy')[0], '氵');
  assert.equal(searchFamilies(data, '85')[0], '氵');
  assert.ok(searchFamilies(data, '120').length < 5, 'a Kangxi number does not match every meaning');
  assert.equal(searchFamilies(data, 'qing')[0], '青');
  assert.equal(searchFamilies(data, 'qīng')[0], '青');
  assert.deepEqual(searchFamilies(data, ''), []);
});

test('the radical (部首): parseAcjk reads the "." mark, parts.json keeps its strokes', () => {
  assert.deepEqual(parseAcjk('请⿰讠.2青8').radical, [0, 1]);
  assert.deepEqual(parseAcjk('人.2').radical, [], 'the whole character is its radical');
  const rad = (ch) => charRecord(raw.chars[ch]).radical;
  assert.deepEqual(rad('院'), [0, 1], '阝 on the left');
  assert.deepEqual(rad('想'), [9, 10, 11, 12], '心 at the bottom');
  assert.deepEqual(rad('国'), [0, 1, 7], '囗 around 玉');
  assert.deepEqual(rad('人'), [], 'its own radical: drawn all black');
  let marked = 0;
  for (const [ch, r] of Object.entries(raw.chars)) {
    const rec = charRecord(r);
    if (!rec.radical.length) continue;
    marked++;
    assert.ok(rec.radical.length < rec.count && rec.radical.every((i) => i >= 0 && i < rec.count), `${ch}: the radical's strokes are inside the character`);
  }
  assert.ok(marked > 3000, `${marked} characters have a radical marked`);
});
