// Parts of speech (词性) in Hanzi Drill (2026-12-27): reading the column, keeping it in its own
// field, old lists read again, the word-class index and the Passages tags, the HSK 1-3 labels,
// capital letters in words (T恤).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readPos, posText, isPosText, posLabel, posSpeech, posTerm, posGroup } from '../../js/core/pos.js';
import { readText, toLessonText, boxText, chineseChars } from '../../js/core/extract.js';
import { withIds, rereadForPos, sameMeaning } from '../../js/core/lists.js';
import { clash, isPair } from '../../js/core/match.js';
import { bankFor } from '../../js/core/gaps.js';
import { posIndex, tagText, rowTags, posOf } from '../../js/core/postags.js';
import { popupCells, popupPlace, MIN_CELL } from '../../js/ui/gaozhi.js';
import { readHsk } from '../../js/core/hsk.js';
import { readPassage, gaozhiRows } from '../../js/core/gaozhi.js';
import { cardLines, ownLabelled, lineEntry } from '../../js/core/wordcards.js';
import { toPassageText } from '../../js/core/grid/passage.js';

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

test('readPos reads the 16 parts of speech, up to three, the separable mark and other forms', () => {
  assert.deepEqual(readPos('n.'), { value: 'n.', separable: false, dropped: 0 });
  assert.equal(readPos('v./prep./adv.').value, 'v./prep./adv.');
  assert.deepEqual(readPos('v. sep.'), { value: 'v.', separable: true, dropped: 0 });
  assert.deepEqual(readPos('v./n. sep.'), { value: 'v./n.', separable: true, dropped: 0 });
  for (const form of ['离合词', 'sep. v.', 'separable verb', 'VO', 'động từ li hợp']) assert.deepEqual(readPos(form), { value: 'v.', separable: true, dropped: 0 }, form);
  for (const [form, abbr] of [['疑问代词', 'pron.'], ['方位名词', 'n.'], ['时量词', 'm.'], ['a.', 'adj.'], ['ad.', 'adv.'], ['modal v.', 'mod.'], ['trợ động từ', 'mod.'], ['名词', 'n.'], ['动', 'v.']]) assert.equal(readPos(form).value, abbr, form);
  assert.equal(readPos('-').value, '-');
  assert.equal(readPos('adj./v./adv./n.').dropped, 1);
  for (const meaning of ['teacher', 'to go', 'time; when', 'hot (one)']) assert.equal(readPos(meaning), null, meaning);
});

test('labels, speech and writing back', () => {
  assert.equal(posLabel('mod.'), '能愿动词 néngyuàn dòngcí modal v.');
  assert.equal(posLabel('v.', true), '动词 dòngcí v. · 离合 líhé');
  assert.equal(posLabel('-'), '');
  assert.equal(posSpeech('v./n.', true), '动词，名词，离合词');
  assert.equal(posTerm('adj./prep.'), '形容词');
  assert.equal(posGroup('mod.'), 'v');
  assert.equal(posText('v./n.', true), 'v./n. sep.');
  assert.ok(isPosText('n.') && isPosText('v. sep.') && isPosText('-'));
  assert.ok(!isPosText('girlfriend'));
});

test('the list reader keeps the part of speech out of the meaning', () => {
  const entries = readText('# B\n女朋友 | nǚ péngyou | n. | girlfriend\n> 友 | yǒu → you | friend\n对 | duì | adj./prep. | right; towards\n国 | guó | n.\n你好 | nǐ hǎo | - | hello\n睡觉 | shuìjiào | v. sep. | to sleep\n', 'x').entries;
  const by = (w) => entries.find((e) => e.word === w);
  assert.equal(by('女朋友').meaning, 'girlfriend');
  assert.equal(by('女朋友').partOfSpeech, 'n.');
  assert.equal(by('友').partOfSpeech, undefined, 'a character line has none');
  assert.equal(by('对').meaning, 'right; towards');
  assert.equal(by('国').partOfSpeech, 'n.');
  assert.equal(by('国').meaning, '');
  assert.equal(by('你好').partOfSpeech, '-');
  assert.ok(by('睡觉').separable);
  // A list without the column reads as before.
  const plain = readText('# B\n女朋友 | nǚ péngyou | girlfriend\n', 'x').entries[0];
  assert.equal(plain.meaning, 'girlfriend');
  assert.equal(plain.partOfSpeech, undefined);
});

test('Save as .txt writes the column back, and it reads the same', () => {
  const entries = readText('# B\n睡觉 | shuìjiào | v. sep. | to sleep\n在 | zài | v./prep./adv. | at\n', 'x').entries;
  const text = toLessonText('B', entries);
  assert.match(text, /睡觉 \| shuìjiào \| v\. sep\. \| to sleep/);
  assert.deepEqual(readText(text, 'x').entries.map((e) => [e.partOfSpeech, !!e.separable, e.meaning]), [['v.', true, 'to sleep'], ['v./prep./adv.', false, 'at']]);
});

test('a list saved before the column was read is read again, keeping its ids', () => {
  const rawText = '# B\n苹果 | píngguǒ | n. | apple\n米饭 | mǐfàn | n. | rice\n';
  // What the old reader stored.
  const old = { rawText, entries: [{ id: 'a', word: '苹果', depth: 0, meaning: 'n.; apple' }, { id: 'b', word: '米饭', depth: 0, meaning: 'n.; rice' }] };
  const entries = rereadForPos(old);
  assert.deepEqual(entries.map((e) => [e.id, e.meaning, e.partOfSpeech]), [['a', 'apple', 'n.'], ['b', 'rice', 'n.']]);
  assert.equal(rereadForPos({ rawText: '# B\n苹果 | píngguǒ | apple\n', entries: [] }), null, 'nothing to change');
});

test('Match and Fill the gap no longer treat every noun as the same meaning (Bài 11)', async () => {
  const entries = withIds(readText(await read('tests/fixtures/bai11.txt'), 'x').entries);
  const by = (w) => entries.find((e) => e.word === w && !e.depth);
  assert.ok(!sameMeaning(by('饭店'), by('大学')));
  assert.ok(!clash(by('饭店'), by('大学')));
  assert.ok(!isPair(by('饭店'), by('大学')), 'a wrong pair of nouns is wrong');
  const bank = bankFor(entries, by('咖啡'), { rng: () => 0.3 }).map((id) => entries.find((e) => e.id === id).word);
  assert.ok(bank.filter((w) => by(w) && by(w).partOfSpeech === 'n.').length >= 3, `other nouns in the bank: ${bank}`);
});

test('Bài 11 (corrected): every word has a part of speech; the five fixes and the separable verbs', async () => {
  const words = readText(await read('tests/fixtures/bai11.txt'), 'x').entries.filter((e) => !e.depth);
  assert.equal(words.length, 58);
  assert.ok(words.every((e) => e.partOfSpeech), 'no word without one');
  const pos = (w) => words.find((e) => e.word === w).partOfSpeech;
  assert.equal(pos('在'), 'v./prep./adv.');
  assert.equal(pos('要'), 'mod./v.');
  assert.equal(pos('睡'), 'v.');
  assert.equal(pos('热的'), '-');
  assert.equal(pos('一杯'), '-');
  assert.deepEqual(words.filter((e) => e.separable).map((e) => e.word), ['开车', '起床', '睡觉']);
  assert.ok(words.some((e) => e.word === 'T恤'));
});

test('capital letters next to a character keep their box: T恤, 卡拉OK', () => {
  assert.equal(boxText('T恤'), 'T恤');
  assert.equal(boxText('卡拉OK'), '卡拉OK');
  assert.equal(boxText('这件T恤三十九块。'), '这件T恤三十九块。');
  assert.equal(boxText('OK 你好'), '你好', 'letters after a space are still dropped');
  assert.equal(boxText('nǐ hǎo 你好'), '你好');
  assert.equal(chineseChars('T恤'), '恤');
  const p = readPassage('# x\nT恤 | T xù | n. | T-shirt\n= 这件T恤三十九块。 | Zhè jiàn T xù sānshíjiǔ kuài. | This T-shirt is 39 kuai.\n', 'x');
  assert.deepEqual(p.sentences.map((s) => s.text), ['T恤', '这件T恤三十九块。']);
  assert.deepEqual(p.sentences.map((s) => s.dropped), [[], []]);
});

test('the word-class index finds the longest labelled word, lists before HSK', () => {
  const own = [{ word: '图书馆', partOfSpeech: 'n.' }];
  const lists = [{ word: '书', partOfSpeech: 'n.' }, { word: '看', partOfSpeech: 'v.' }, { word: '在', partOfSpeech: 'v./prep.' }, { word: '你好', partOfSpeech: '-' }];
  const hsk = [{ word: '在', partOfSpeech: 'v./prep./adv.' }, { word: '我', partOfSpeech: 'pron.' }];
  const index = posIndex(own, lists, hsk);
  assert.equal(index.get('在').partOfSpeech, 'v./prep.', 'the list wins over HSK');
  assert.ok(!index.has('你好'), '"-" gets no tag');
  const tags = tagText('我在图书馆看书。你好！', index);
  assert.deepEqual(tags.map((t) => [t.word, t.start, t.end]), [['我', 0, 1], ['在', 1, 2], ['图书馆', 2, 5], ['看', 5, 6], ['书', 6, 7]]);
});

test('row tags sit under their word, cut at the end of a row', () => {
  const passage = readPassage('我在图书馆看书。', 'x');
  const index = posIndex([{ word: '图书馆', partOfSpeech: 'n.' }, { word: '我', partOfSpeech: 'pron.' }]);
  const rows = gaozhiRows(passage, 18);
  const tags = rowTags(rows, (s) => tagText(passage.sentences[s].text, index));
  assert.deepEqual(tags[0].map((t) => [t.col, t.span, t.tag.word]), [[2, 1, '我'], [4, 3, '图书馆']]);
});

test('word cards keep the file’s parts of speech (Passages)', async () => {
  const passage = readPassage(await read('tests/fixtures/bai11.txt'), 'Bài 11');
  const cards = cardLines(passage);
  const sleep = cards.find((c) => c.head && c.head.text === '睡觉');
  assert.equal(sleep.head.partOfSpeech, 'v.');
  assert.ok(sleep.head.separable);
  const own = ownLabelled(passage);
  assert.ok(own.some((e) => e.word === '在' && e.partOfSpeech === 'v./prep./adv.'));
  assert.equal(lineEntry(passage, sleep.head.s).entry.partOfSpeech, 'v.');
  // Saved as .txt from the Passages tab: the column is kept.
  assert.match(toPassageText(passage), /睡觉 \| shuìjiào \| v\. sep\. \| to sleep/);
});

test('HSK 1-3: every word has a part of speech from the list (written by AI, unchecked)', async () => {
  for (const level of [1, 2, 3]) {
    const entries = readHsk(await read(`data/hsk/hsk${level}.txt`), level);
    const missing = entries.filter((e) => !e.partOfSpeech).map((e) => e.word);
    assert.deepEqual(missing, [], `HSK ${level} words without one`);
    for (const e of entries) assert.ok(!/^(n|v|adj|adv|pron|prep|conj|part|num|m|mod)\.\s*;/.test(e.meaning), `${e.word}: the label is not in the meaning`);
  }
  const hsk1 = readHsk(await read('data/hsk/hsk1.txt'), 1);
  const get = (w, py) => hsk1.find((e) => e.word === w && (!py || e.pinyin === py));
  assert.equal(get('在').partOfSpeech, 'v./prep./adv.');
  assert.equal(get('爱').meaning, 'to love; to like');
  assert.ok(get('睡觉').separable);
  assert.equal(get('还', 'huán').partOfSpeech, 'v.');
});

test('a card’s word without a label in the file gets the one its sentences use (posOf)', () => {
  const index = posIndex([{ word: '时候', partOfSpeech: 'n.' }], [{ word: '睡觉', partOfSpeech: 'v.', separable: true }]);
  assert.equal(posOf('时候', index).partOfSpeech, 'n.');
  assert.ok(posOf('睡觉', index).separable);
  assert.equal(posOf('饭店', index), null);
  assert.equal(posOf('时候', null), null);
});

test('a tag’s pop-up: one box per character, all in one row that fits the screen', () => {
  // 名词 from a big tag: two boxes as big as one character's pop-up would be, if they fit.
  const two = popupCells([['名', '词']], 188, 500);
  assert.equal(two.cell, 188);
  assert.deepEqual(two.lefts, [0, 194]);
  assert.equal(two.width, 382);
  // On a phone (359 px of room) they shrink to fit.
  const phone = popupCells([['名', '词']], 220, 359);
  assert.ok(phone.width <= 359 && phone.cell < 220);
  // 能愿动词: four boxes; 动词/介词/副词: six, with a wider gap between the terms.
  assert.ok(popupCells([['能', '愿', '动', '词']], 120, 359).width <= 359);
  const three = popupCells([['动', '词'], ['介', '词'], ['副', '词']], 120, 359);
  assert.equal(three.lefts.length, 6);
  assert.equal(three.lefts[2] - three.lefts[1], three.cell + 16);
  assert.ok(three.cell >= MIN_CELL);
  // One character: one box, the old size.
  assert.deepEqual(popupCells([['好']], 150, 359), { cell: 150, width: 150, lefts: [0] });
  // A wide, low pop-up is placed by its own height.
  const area = { left: 0, right: 375, top: 0, bottom: 700, width: 375, height: 700 };
  assert.deepEqual(popupPlace({ left: 180, right: 200, top: 500, bottom: 520, width: 20, height: 20 }, area, 300, 10, 8, null, 140), { left: 40, top: 350, below: false });
});
