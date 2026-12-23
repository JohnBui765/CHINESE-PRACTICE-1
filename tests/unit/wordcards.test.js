// The Passages tab's word-list mode (js/core/wordcards.js): one card per word, asked for on
// 2026-12-23 in place of one 稿纸 row per line of the file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readPassage } from '../../js/core/gaozhi.js';
import { viewOf, focusRange, cardLines, wordCards, lineEntry, textCells, BIG_WORD_BOXES } from '../../js/core/wordcards.js';

const bai12 = async () => readPassage(await readFile(new URL('../fixtures/bai12_wordlist.txt', import.meta.url), 'utf8'), 'Bai_12');
const DIALOGUE = '# 在商店 | Zài shāngdiàn | At the shop\n1 | 王方：你好！ | Wáng Fāng: Nǐ hǎo! | Wang Fang: Hello!\n# total: 1';
const row = (r) => r.cells.map((c) => (c.kind === 'indent' ? '▒' : c.kind === 'empty' ? '·' : c.focus ? `[${c.ch}]` : c.ch)).join('');

test('which view: a word list is shown as cards unless it was saved as a passage', async () => {
  const words = await bai12();
  assert.equal(viewOf('wordlist', words), 'cards');
  assert.equal(viewOf(undefined, words), 'cards', 'saved before the choice existed');
  assert.equal(viewOf('passage', words), 'grid', 'the owner chose Passage');
  assert.equal(viewOf('wordlist', readPassage(DIALOGUE, 'x')), 'grid', 'not a word list: nothing to put on cards');
  assert.equal(viewOf(undefined, null), 'grid');
});

test('the word marked in its sentence: its first place, punctuation of the word ignored', () => {
  assert.deepEqual(focusRange('外边的雨很大，不要去了。', '雨'), [3, 4]);
  assert.deepEqual(focusRange('今天天气怎么样？冷吗？', '天气'), [2, 4]);
  assert.deepEqual(focusRange('你好！我是王明。', '你好！'), [0, 2]);
  assert.equal(focusRange('我喜欢猫。', '狗'), null);
  assert.equal(focusRange('我喜欢猫。', ''), null);
});

test('Bài 12: 24 cards, every line kept (29 sentences, 20 characters)', async () => {
  const p = await bai12();
  const cards = cardLines(p);
  assert.equal(cards.length, 24);
  assert.ok(cards.every((c) => c.head), 'every card has its word');
  assert.equal(cards.reduce((n, c) => n + c.parts.length, 0), 20);
  assert.equal(cards.reduce((n, c) => n + c.examples.length, 0), 29);
  assert.deepEqual(
    cards.map((c) => c.head.text),
    ['天气', '这里', '天', '下雨', '了', '雨', '有点儿', '觉得', '冷', '下', '雪', '来', '公司', '生病', '看病', '病', '一点儿', ...cards.slice(17).map((c) => c.head.text)],
  );
  assert.ok(cards.every((c) => c.head.big), `every word is at most ${BIG_WORD_BOXES} boxes`);
});

test('a card: its word, its tiles, and each sentence on a strip after one yellow box', async () => {
  const p = await bai12();
  const [first] = wordCards(p, 15);
  assert.deepEqual(first.head, { s: 0, text: '天气', pinyin: 'tiānqì', meaning: 'weather', big: true });
  assert.deepEqual(first.parts.map((x) => [x.text, x.pinyin, x.meaning]), [['天', 'tiān', 'day; sky'], ['气', 'qì', 'air']]);
  assert.deepEqual(first.strips.map((x) => x.label), ['', '天'], 'a part\u2019s sentence is labelled with the part');
  // The word's own sentence: the word in grey (focus); the part's sentence: the part.
  assert.equal(row(first.strips[0].rows[0]), '▒今天[天][气]怎么样？冷吗？···');
  assert.equal(row(first.strips[1].rows[0]), '▒我们在中国玩了三[天]。····');
  // The yellow box and the empty boxes at the end read the sentence; every box knows it.
  const cells = first.strips[0].rows[0].cells;
  assert.equal(first.strips[0].rows[0].say, first.strips[0].s);
  assert.equal(first.strips[0].rows[0].paragraph, null, 'a strip is not a paragraph');
  assert.ok(cells.filter((c) => c.kind === 'char').every((c) => c.sentence === first.strips[0].s && c.pinyin));
  assert.deepEqual(first.strips[0].rows[0].ends, [first.strips[0].s], 'its English goes under its last row');
});

test('a long sentence carries on to the next row with Hanzi Grid\u2019s line rules', () => {
  const p = readPassage('# x\n好 | hǎo | good\n= 我觉得今天的天气非常好，我们一起去公园玩吧，好不好？ | Wǒ juéde jīntiān de tiānqì fēicháng hǎo, wǒmen yìqǐ qù gōngyuán wán ba, hǎo bu hǎo? | x', 'x');
  const [card] = wordCards(p, 15);
  const rows = card.strips[0].rows;
  assert.equal(rows.length, 2);
  assert.equal(rows[0].cells.length, 15);
  assert.equal(rows[0].cells[0].kind, 'indent');
  assert.equal(rows[1].cells[0].kind, 'char', 'only the first row has the yellow box');
  assert.equal(rows[0].cells.filter((c) => c.focus).map((c) => c.ch).join(''), '好', 'the first 好 only');
});

test('a sentence entry is shown as a strip, not large boxes; lines before the first word get a card', () => {
  const p = readPassage('= 我们一起去吧。 | Wǒmen yìqǐ qù ba. | Let us go.\n你好，我叫王明，很高兴认识你。 | Nǐ hǎo, wǒ jiào Wáng Míng, hěn gāoxìng rènshi nǐ. | Hi, I am Wang Ming.\n> 认识 | rènshi | v. | to know\n> 高兴 | gāoxìng | glad', 'x');
  const cards = cardLines(p);
  assert.equal(cards.length, 2);
  assert.equal(cards[0].head, null);
  assert.equal(cards[0].examples.length, 1);
  assert.equal(cards[1].head.big, false);
  assert.deepEqual(cards[1].parts.map((x) => x.text), ['认识', '高兴']);
});

test('the word page of a card\u2019s word or tile comes from the file', async () => {
  const p = await bai12();
  const { entry, entries } = lineEntry(p, 0);
  assert.equal(entry.word, '天气');
  assert.equal(entry.meaning, 'weather');
  assert.equal(entry.lookup, true, 'no progress');
  assert.equal(entry.example, '今天天气怎么样？冷吗？');
  assert.deepEqual(entries.map((e) => [e.word, e.depth]), [['天气', 0], ['天', 1], ['气', 1]]);
  const part = lineEntry(p, 2);
  assert.equal(part.entry.word, '天');
  assert.equal(part.entry.example, '我们在中国玩了三天。');
  assert.equal(lineEntry(p, 1), null, 'a sentence line: the character\u2019s own page instead');
});

test('a tile\u2019s boxes: its characters with their pinyin as said', async () => {
  const p = await bai12();
  const at = p.sentences.findIndex((s) => s.kind === 'part' && s.text === '有');
  assert.deepEqual(textCells(p, at).map((c) => [c.ch, c.pinyin]), [['有', 'yóu']]);
});

test('no speaker icon, and the grey word touches only its characters (the owner\u2019s choices)', async () => {
  const ui = await readFile(new URL('../../js/ui/gaozhi.js', import.meta.url), 'utf8');
  assert.doesNotMatch(ui, /gz-spk|<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9\.5h3\.5/);
  const css = await readFile(new URL('../../css/screens/passages.css', import.meta.url), 'utf8');
  const rules = [...css.matchAll(/([^{}]*gz-focus[^{}]*)\{([^}]*)\}/g)];
  assert.ok(rules.length >= 1);
  for (const [, selector, body] of rules) {
    assert.match(selector, /\.gz-ch/, 'only the characters are styled');
    assert.doesNotMatch(body, /background/);
  }
});
