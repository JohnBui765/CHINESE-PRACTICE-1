// The Passages tab: Hanzi Grid's reader and 稿纸 line rules (js/core/grid/, copied unchanged)
// as the screen uses them (js/core/gaozhi.js), and passages in the store and in backups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readPassage, gaozhiRows, columnsOf, passageCounts, countsLabel, checksFor, canSave, paragraphSentences, sentenceOf, DEFAULT_COLUMNS } from '../../js/core/gaozhi.js';
import { toPassageText } from '../../js/core/grid/passage.js';
import { pinyinScale, popupPlace, popupSize, boxGestures, STROKE_SPEEDS, HOLD_MS } from '../../js/ui/gaozhi.js';
import * as store from '../../js/data/store.js';

const DIALOGUE = `# 在商店 | Zài shāngdiàn | At the shop
1 | 王方：你好！ | Wáng Fāng: Nǐ hǎo! | Wang Fang: Hello!
1 | 请问，这个多少钱？ | Qǐngwèn, zhège duōshao qián? | Excuse me, how much is this?
2 | 李明：这儿有二十块。 | Lǐ Míng: Zhèr yǒu èrshí kuài. | Li Ming: Here is twenty yuan.
3 | 他笑着说：“好，我买一个。你也要吗？” | Tā xiàozhe shuō: "Hǎo, wǒ mǎi yí ge. Nǐ yě yào ma?" | He smiled and said: "OK, I'll buy one. Do you want one too?"
# total: 4`;

// A row as text: · empty, ▒ indent, a joined mark after its box in brackets.
const show = (row) => row.cells.map((c) => (c.kind === 'indent' ? '▒' : c.ch || '·') + (c.joined.length ? `[${c.joined.join('')}]` : '')).join('');

test('a dialogue reads into a title and one paragraph per turn', () => {
  const p = readPassage(DIALOGUE, 'x');
  assert.equal(p.name, '在商店');
  assert.deepEqual(p.title, { text: '在商店', pinyin: 'Zài shāngdiàn', meaning: 'At the shop' });
  assert.equal(p.sentences.length, 4);
  assert.deepEqual(p.sentences.map((s) => s.paragraph), [1, 1, 2, 3]);
  assert.equal(p.sentences[3].text, '他笑着说：“好，我买一个。你也要吗？”');
  assert.equal(p.sentences[3].pinyin, 'Tā xiàozhe shuō: "Hǎo, wǒ mǎi yí ge. Nǐ yě yào ma?"');
});

test('18 boxes per row: the rows of Hanzi Grid\'s 10 mm PDF', () => {
  const rows = gaozhiRows(readPassage(DIALOGUE, 'x'), 18).map(show);
  assert.deepEqual(rows, [
    '·······在商店········',
    '▒▒王方：你好！请问，这个多少钱？·',
    '▒▒李明：这儿有二十块。······',
    '▒▒他笑着说：“好，我买一个。你也要',
    '吗？”···············',
  ]);
});

test('10 boxes: a mark that may not start a row joins the last box; “ never ends a row', () => {
  const rows = gaozhiRows(readPassage(DIALOGUE, 'x'), 10);
  // columnsOf only allows 15, 18, 20: 10 becomes the default.
  assert.equal(rows[0].cells.length, DEFAULT_COLUMNS);
  const p = readPassage('1 | 我们去公园玩，好吗？ |  | \n1 | 他说：“好！” |  | ', 'x');
  // 15 boxes: 我们去公园玩，好吗？ fills 2 + 10; 他说： fills 13-15, “ would take box 16: next row.
  assert.deepEqual(gaozhiRows(p, 15).map(show), ['▒▒我们去公园玩，好吗？他说：', '“好！”···········']);
  const full = readPassage('1 | 我和妈妈每天早上一起去公园里走路。” |  | ', 'x');
  const rows18 = gaozhiRows(full, 18);
  assert.deepEqual(rows18.map(show), ['▒▒我和妈妈每天早上一起去公园里走路[。”]']);
  assert.equal(rows18[0].cells[17].kind, 'char');
});

test('boxes per row: 15, 18 or 20; anything else is 18', () => {
  assert.equal(columnsOf(15), 15);
  assert.equal(columnsOf('20'), 20);
  assert.equal(columnsOf(12), 18);
  assert.equal(columnsOf(undefined), 18);
  const p = readPassage(DIALOGUE, 'x');
  for (const n of [15, 18, 20]) {
    const rows = gaozhiRows(p, n);
    assert.ok(rows.every((r) => r.cells.length === n));
    // The title is centred: floor((n - 3) / 2) empty boxes before it.
    assert.equal(rows[0].cells.findIndex((c) => c.ch === '在'), Math.floor((n - 3) / 2));
    assert.ok(rows[0].title && !rows[1].title);
  }
});

test('each box gets its syllable in lower case; marks get none; 儿 of an r-ending gets r', () => {
  const rows = gaozhiRows(readPassage(DIALOGUE, 'x'), 18);
  const pinyinOf = (row) => row.cells.filter((c) => c.kind === 'char' || c.kind === 'mark').map((c) => c.pinyin);
  assert.deepEqual(pinyinOf(rows[0]), ['zài', 'shāng', 'diàn']);
  assert.deepEqual(pinyinOf(rows[1]).slice(0, 6), ['wáng', 'fāng', '', 'nǐ', 'hǎo', '']);
  assert.deepEqual(pinyinOf(rows[2]), ['lǐ', 'míng', '', 'zhè', 'r', 'yǒu', 'èr', 'shí', 'kuài', '']);
  // The sentence each box belongs to (-1 = the title), for the screen.
  assert.equal(rows[0].cells.find((c) => c.ch === '在').sentence, -1);
  assert.equal(rows[2].cells.find((c) => c.ch === '李').sentence, 2);
  assert.equal(rows[2].cells[17].sentence, null);
});

test('sound and translation: what each row reads, where each paragraph starts, where each sentence ends', () => {
  const p = readPassage(`${DIALOGUE.replace('# total: 4', '')}4 | 杯 | bēi | cup\n# total: 5`, 'x');
  const rows = gaozhiRows(p, 18);
  // The empty boxes of a row read its last sentence (the title row: the title; 杯 alone: 杯).
  assert.deepEqual(rows.map((r) => r.say), [-1, 1, 2, 3, 3, 4]);
  // The rows that open a paragraph carry its number (its indent boxes read it).
  assert.deepEqual(rows.map((r) => r.paragraph), [null, 1, 2, 3, null, 4]);
  // A sentence's English goes under the row where its last box is (吗？” runs on to row 5).
  assert.deepEqual(rows.map((r) => r.ends), [[-1], [0, 1], [2], [], [3], [4]]);
  assert.deepEqual(paragraphSentences(p, 1), [0, 1]);
  assert.deepEqual(paragraphSentences(p, 9), []);
  assert.deepEqual(sentenceOf(p, -1), { text: '在商店', meaning: 'At the shop' });
  assert.deepEqual(sentenceOf(p, 4), { text: '杯', meaning: 'cup' });
  assert.deepEqual(sentenceOf(p, 99), { text: '', meaning: '' });
  // Without a title: no title row, nothing reads -1.
  const plain = gaozhiRows(readPassage('王方：你好！\n李明：二十块。', 'x'), 18);
  assert.deepEqual(plain.map((r) => [r.say, r.paragraph]), [[0, 1], [1, 2]]);
});

test('pinyin that does not fit leaves the boxes blank, never shifted', () => {
  const p = readPassage('1 | 我很好。 | Wǒ hěn. | I am fine.', 'x');
  const cells = gaozhiRows(p, 18)[0].cells.filter((c) => c.kind === 'char');
  assert.deepEqual(cells.map((c) => c.pinyin), ['', '', '']);
  const checks = checksFor(p, null);
  assert.match(checks.sentences[0].warnings.join(' '), /pinyin does not fit/);
});

test('plain Chinese text: each line a paragraph, no pinyin', () => {
  const p = readPassage('王方：你好！请问，这个多少钱？\n李明：二十块。', 'Shop');
  assert.equal(p.plain, true);
  assert.equal(p.name, 'Shop');
  assert.deepEqual(p.sentences.map((s) => `${s.paragraph}${s.text}`), ['1王方：你好！', '1请问，这个多少钱？', '2李明：二十块。']);
  assert.ok(gaozhiRows(p, 18).every((r) => r.cells.every((c) => c.pinyin === '')));
});

test('counts and what can be saved', () => {
  const p = readPassage(DIALOGUE, 'x');
  assert.deepEqual(passageCounts(p), { boxes: 44, characters: 28, sentences: 4, paragraphs: 3 });
  assert.equal(countsLabel(p), '3 paragraphs · 44 boxes');
  assert.equal(countsLabel(readPassage('好。', 'x')), '1 paragraph · 2 boxes');
  assert.deepEqual(canSave(p, checksFor(p, null)), { ok: true, reason: '' });
  assert.equal(canSave(null).ok, false);
  const unfinished = readPassage(`${DIALOGUE.replace('# total: 4', '')}\n# continue from paragraph 4`, 'x');
  assert.equal(canSave(unfinished, checksFor(unfinished, null)).reason, 'unfinished');
  const example = readPassage('# 我的小猫 | Wǒ de xiǎo māo | My little cat\n1 | 我养了一只小猫。 | Wǒ yǎng le yì zhī xiǎo māo. | I have a little cat.\n1 | 它很喜欢睡觉。 | Tā hěn xǐhuan shuìjiào. | It loves to sleep.\n2 | 下雨的时候，小猫不去外边。 | Xià yǔ de shíhou, xiǎo māo bú qù wàibian. | When it rains, the little cat doesn\'t go outside.\n# total: 3', 'x');
  assert.equal(canSave(example, checksFor(example, null)).reason, 'example');
  assert.equal(canSave(readPassage('hello', 'x'), null).reason, 'empty');
});

test('the character lists: a character missing from the fonts is an error on its sentence', async () => {
  const p = readPassage('1 | 我们國家很大。 |  | ', 'x');
  const sets = { common: new Set([...'我们家很大']), fonts: new Set([...'我们家很大']) };
  const checks = checksFor(p, sets);
  assert.match(checks.sentences[0].errors.join(' '), /國/);
  assert.equal(canSave(p, checks).ok, true); // the screen still shows it (only the PDF refuses)
});

test('saved as text, read back the same', () => {
  const p = readPassage(DIALOGUE, 'x');
  const again = readPassage(toPassageText(p), 'y');
  assert.deepEqual(again.title, p.title);
  assert.deepEqual(again.sentences.map((s) => [s.paragraph, s.text, s.pinyin, s.meaning]), p.sentences.map((s) => [s.paragraph, s.text, s.pinyin, s.meaning]));
});

test('long syllables get a smaller font so they fit over their box', () => {
  assert.equal(pinyinScale('nǐ'), 0.42);
  assert.ok(pinyinScale('zhuàng') < 0.42);
  // About 0.55 em per letter: six letters stay inside the box.
  assert.ok(pinyinScale('zhuàng') * 6 * 0.55 <= 1);
});

test('the stroke pop-up: above the tapped box, below it when there is no room, never past the edges', () => {
  const area = { left: 0, right: 375, top: 100, bottom: 800 };
  // About 4½ boxes: 19 px boxes (18 a row on an iPhone) → the 120 px minimum; 40 px → 180 px;
  // 60 px boxes on a computer → the 220 px maximum.
  assert.equal(popupSize(19), 120);
  assert.equal(popupSize(40), 180);
  assert.equal(popupSize(60), 220);
  // A box in the middle of the screen: centred above it.
  assert.deepEqual(popupPlace({ left: 180, right: 200, top: 500, bottom: 520, width: 20, height: 20 }, area, 188), { left: 96, top: 302, below: false });
  // Near the top: below it.
  assert.deepEqual(popupPlace({ left: 180, right: 200, top: 150, bottom: 170, width: 20, height: 20 }, area, 188), { left: 96, top: 180, below: true });
  // Near the right edge: kept inside.
  assert.equal(popupPlace({ left: 350, right: 370, top: 500, bottom: 520, width: 20, height: 20 }, area, 188).left, 375 - 188 - 8);
  // Near the left edge.
  assert.equal(popupPlace({ left: 2, right: 22, top: 500, bottom: 520, width: 20, height: 20 }, area, 188).left, 8);
  // A box near the bottom right, where the corner button is: the pop-up moves up above the
  // button instead of covering it.
  const fab = { left: 311, right: 359, top: 718, bottom: 766 };
  const low = popupPlace({ left: 330, right: 350, top: 640, bottom: 660, width: 20, height: 20 }, area, 120, 10, 8, fab);
  assert.equal(low.top + 120 <= fab.top, true);
  // A pop-up nowhere near the button is not moved.
  assert.deepEqual(popupPlace({ left: 180, right: 200, top: 500, bottom: 520, width: 20, height: 20 }, area, 188, 10, 8, fab), { left: 96, top: 302, below: false });
});

test('five stroke speeds, slowest to fastest; the three saved before keep their speed', () => {
  assert.deepEqual(Object.keys(STROKE_SPEEDS), ['slowest', 'slow', 'normal', 'quick', 'fast']);
  assert.deepEqual(Object.values(STROKE_SPEEDS).map((v) => v.speed), [0.25, 0.5, 1, 1.5, 2]);
  assert.deepEqual(Object.values(STROKE_SPEEDS).map((v) => v.label), ['0.25×', '0.5×', '1×', '1.5×', '2×']);
});

// A stand-in for the grid element: listeners by name, events with a target that knows its box.
function fakeGrid() {
  const listeners = {};
  const box = { dataset: { ch: '商', i: '3' } };
  const fire = (type, extra = {}) => listeners[type]({ button: 0, clientX: 10, clientY: 10, cancelable: true, target: { closest: (sel) => (extra.onMark ? null : box) }, preventDefault() {}, stopImmediatePropagation() {}, ...extra });
  return { el: { addEventListener: (t, f) => (listeners[t] = f), removeEventListener: (t) => delete listeners[t], contains: () => true }, fire, box, listeners };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('gestures: a tap, a long press (its click swallowed), and a finger that scrolls does neither', async () => {
  const g = fakeGrid();
  const log = [];
  const off = boxGestures(g.el, { onTap: (b) => log.push(`tap ${b.dataset.ch}`), onHold: (b) => log.push(`hold ${b.dataset.ch}`) });
  // A tap.
  g.fire('pointerdown');
  g.fire('pointerup');
  g.fire('click');
  // A long press, then the click the browser may send after it.
  g.fire('pointerdown');
  await wait(HOLD_MS + 60);
  g.fire('pointerup');
  g.fire('click');
  // A scroll: the finger moves, the browser cancels the pointer and sends no click.
  g.fire('pointerdown');
  g.fire('pointermove', { clientX: 10, clientY: 40 });
  await wait(HOLD_MS + 60);
  g.fire('pointercancel');
  // A long press with no click after it (iOS), then a tap: the tap still counts.
  g.fire('pointerdown');
  await wait(HOLD_MS + 60);
  g.fire('pointerup');
  g.fire('pointerdown');
  g.fire('pointerup');
  g.fire('click');
  // A tap on a punctuation mark or an empty box: nothing.
  g.fire('pointerdown', { onMark: true });
  g.fire('click', { onMark: true });
  assert.deepEqual(log, ['tap 商', 'hold 商', 'hold 商', 'tap 商']);
  off();
  assert.deepEqual(Object.keys(g.listeners), []);
});

test('gestures: hold, then drag across boxes to pick them; lift where you held for the word page', async () => {
  const g = fakeGrid();
  // Boxes in reading order; the finger's x picks the one under it (10 px each).
  const boxes = ['商', '店', '，', '在'].map((ch, i) => ({ dataset: { ch, i: String(i) }, closest: function () { return this; } }));
  const first = boxes[0];
  const pointAt = (x) => boxes[Math.floor(x / 10)] || null;
  const log = [];
  let blocked = 0;
  const off = boxGestures(g.el, {
    onTap: (b) => log.push(`tap ${b.dataset.ch}`),
    onHold: (b) => log.push(`hold ${b.dataset.ch}`),
    onPick: (a, b) => log.push(`pick ${a.dataset.i}-${b.dataset.i}`),
    onPicking: (a, b) => log.push(a ? `glow ${a.dataset.i}-${b.dataset.i}` : 'glow off'),
    pointAt,
  });
  const down = { target: { closest: () => first }, clientX: 5 };
  // Hold, drag over 店 and ， to 在, lift: the four are picked. The page did not scroll.
  g.fire('pointerdown', down);
  await wait(HOLD_MS + 60);
  for (const x of [8, 15, 25, 35]) {
    g.fire('pointermove', { clientX: x });
    g.fire('touchmove', { preventDefault: () => blocked++ });
  }
  g.fire('pointerup');
  g.fire('click');
  // Hold and lift without leaving the box: the word page.
  g.fire('pointerdown', down);
  await wait(HOLD_MS + 60);
  g.fire('pointermove', { clientX: 7 });
  g.fire('pointerup');
  // Hold, drag away and back: still a pick (of that one box), since the finger went elsewhere.
  g.fire('pointerdown', down);
  await wait(HOLD_MS + 60);
  g.fire('pointermove', { clientX: 15 });
  g.fire('pointermove', { clientX: 5 });
  g.fire('pointerup');
  // A drag before the hold scrolls: no glow, nothing picked, the page may move.
  g.fire('pointerdown', down);
  g.fire('pointermove', { clientX: 40, clientY: 40 });
  g.fire('touchmove', { preventDefault: () => blocked++ });
  await wait(HOLD_MS + 60);
  g.fire('pointerup');
  // The browser takes the touch away mid-pick: the glow goes, nothing happens.
  g.fire('pointerdown', down);
  await wait(HOLD_MS + 60);
  g.fire('pointermove', { clientX: 15 });
  g.fire('pointercancel');
  assert.deepEqual(log, [
    'glow 0-0', 'glow 0-1', 'glow 0-2', 'glow 0-3', 'glow off', 'pick 0-3',
    'glow 0-0', 'glow off', 'hold 商',
    'glow 0-0', 'glow 0-1', 'glow 0-0', 'glow off', 'pick 0-0',
    'glow 0-0', 'glow 0-1', 'glow off',
  ]);
  assert.equal(blocked, 4);
  off();
  assert.deepEqual(Object.keys(g.listeners), []);
});

// A small cascade for passages.css: which value of `prop` an element with `classes`, inside
// ancestors with `ancestors` classes, gets. Only class selectors (.a.b, .x .a.b) are used; a
// selector with anything else (:not, +, [ ]) is skipped. Higher specificity wins, then the later rule.
function cssValue(css, prop, classes, ancestors = []) {
  const rules = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decl = m[2].split(';').map((d) => d.split(':').map((x) => x.trim())).find(([k]) => k === prop);
    if (!decl) continue;
    for (const sel of m[1].split(',').map((x) => x.trim())) rules.push({ sel, value: decl.slice(1).join(':'), order: rules.length });
  }
  let best = null;
  for (const r of rules) {
    if (/[^.\w\s-]/.test(r.sel)) continue;
    const parts = r.sel.split(/\s+/).map((p) => p.split('.').filter(Boolean));
    const last = parts.pop();
    if (!last.every((c) => classes.includes(c))) continue;
    if (!parts.every((p) => p.every((c) => ancestors.includes(c)))) continue;
    const spec = last.length + parts.reduce((n, p) => n + p.length, 0);
    if (!best || spec > best.spec || (spec === best.spec && r.order > best.order)) best = { spec, order: r.order, value: r.value };
  }
  return best ? best.value : null;
}

test("the grid's CSS: the print boxes are hidden outside Compare and every box keeps its own line", async () => {
  const css = await readFile(new URL('../../css/screens/passages.css', import.meta.url), 'utf8');
  const kai = ['gz-box', 'gz-char'];
  const print = ['gz-box', 'gz-print', 'gz-char'];
  // Normal: only the pinyin line and the KaiTi boxes take part (this caught the v2 bug, where the
  // print boxes showed and landed in line 2 after the KaiTi boxes).
  assert.equal(cssValue(css, 'display', print, ['gz', 'gz-row']), 'none');
  assert.equal(cssValue(css, 'display', kai, ['gz', 'gz-row']), 'flex');
  assert.equal(cssValue(css, 'grid-row', kai, ['gz', 'gz-row']), '2');
  assert.equal(cssValue(css, 'grid-row', ['gz-py'], ['gz', 'gz-row']), '1');
  // Compare: the print boxes in line 3, no pinyin line.
  assert.equal(cssValue(css, 'display', print, ['gz', 'gz-compare', 'gz-row']), 'flex');
  assert.equal(cssValue(css, 'grid-row', print, ['gz', 'gz-compare', 'gz-row']), '3');
  assert.equal(cssValue(css, 'grid-row', kai, ['gz', 'gz-compare', 'gz-row']), '2');
  assert.equal(cssValue(css, 'display', ['gz-py'], ['gz', 'gz-compare', 'gz-row']), 'none');
  // Translation: the English lines hidden until it is on.
  assert.equal(cssValue(css, 'display', ['gz-tr'], ['gz']), 'none');
  assert.equal(cssValue(css, 'display', ['gz-tr'], ['gz', 'gz-show-tr']), 'flex');
  // The grid has exactly the columns of the row, so no box can make an extra one.
  assert.equal(cssValue(css, 'grid-template-columns', ['gz-row'], ['gz']), 'repeat(var(--cols), 1fr)');
});

test('the Hanzi Grid files are the passage code itself (copied unchanged, not edited)', async () => {
  const text = await readFile(new URL('../../js/core/grid/passage.js', import.meta.url), 'utf8');
  assert.match(text, /^\/\/ Tab 3 · Passage 稿纸/);
  assert.match(text, /export function passageRows\(passage, columns\)/);
});

test('passages are stored, backed up and restored', async () => {
  await store.openDatabase();
  const saved = await store.savePassage({ id: 'p1', name: '在商店', rawText: DIALOGUE });
  assert.ok(saved.createdAt && saved.updatedAt);
  assert.equal((await store.getPassage('p1')).rawText, DIALOGUE);
  const backup = await store.exportAll();
  assert.equal(backup.passages.length, 1);
  await store.deletePassage('p1');
  assert.equal(await store.getPassage('p1'), null);
  // An old backup (no passages) merged in keeps what is here.
  await store.savePassage({ id: 'p2', name: 'Other', rawText: '好。' });
  await store.importAll({ ...backup, passages: undefined }, { mode: 'merge' });
  assert.equal((await store.getPassages()).length, 1);
  await store.importAll(backup, { mode: 'merge' });
  assert.deepEqual((await store.getPassages()).map((p) => p.id).sort(), ['p1', 'p2']);
  await store.importAll(backup, { mode: 'replace' });
  assert.deepEqual((await store.getPassages()).map((p) => p.id), ['p1']);
  // A broken record in a backup is skipped.
  await store.importAll({ ...backup, passages: [{ id: 'bad' }] }, { mode: 'merge' });
  assert.equal(await store.getPassage('bad'), null);
  assert.equal(store.settings().passageColumns, 18);
  assert.equal(store.settings().passageSpeed, 'normal');
});

test('a word list, the second way: every line its own row with its own pinyin (Bài 12)', async () => {
  const text = await readFile(new URL('../fixtures/bai12_wordlist.txt', import.meta.url), 'utf8');
  const p = readPassage(text, 'Bai_12');
  assert.equal(p.fromWordList, true);
  assert.equal(p.plain, false);
  assert.equal(p.name, 'Bài 12');
  assert.equal(p.title, null);
  assert.equal(p.sentences.length, 73, 'every line, repeats kept');
  assert.deepEqual(p.sentences.slice(0, 3).map((s) => [s.paragraph, s.kind, s.text, s.pinyin, s.meaning]), [
    [1, 'word', '天气', 'tiānqì', 'weather'],
    [2, 'example', '今天天气怎么样？冷吗？', 'Jīntiān tiānqì zěnmeyàng? Lěng ma?', "How's the weather today? Is it cold?"],
    [3, 'part', '天', 'tiān', 'day; sky'],
  ]);
  assert.ok(p.sentences.every((s) => !/[a-z；]/i.test(s.text)), 'no English in the boxes (no 天；)');
  assert.equal(countsLabel(p), '24 words · 29 sentences');
  // Each line starts its own row (indent 2 for a word, 4 under it) and every character has its
  // pinyin: Show pinyin works, 有 shows yóu (as said), 儿 shows r.
  const rows = gaozhiRows(p, 18);
  assert.equal(rows.filter((r) => r.paragraph !== null).length, 73, 'a sound button (the yellow indent) on every line');
  assert.deepEqual(rows[0].cells.slice(0, 4).map((c) => [c.kind, c.ch, c.pinyin]), [['indent', '', ''], ['indent', '', ''], ['char', '天', 'tiān'], ['char', '气', 'qì']]);
  assert.equal(rows[1].cells.filter((c) => c.kind === 'indent').length, 4);
  assert.ok(rows.every((r) => r.cells.every((c) => c.kind !== 'char' || c.pinyin)), 'every character has pinyin');
  const youRow = rows.find((r) => r.cells.some((c) => c.ch === '有') && r.cells.filter((c) => c.kind === 'char').length === 1);
  assert.equal(youRow.cells.find((c) => c.ch === '有').pinyin, 'yóu');
  assert.ok(p.sentences.every((s) => s.meaning));
  assert.deepEqual(canSave(p, checksFor(p, null)), { ok: true, reason: '' });
  assert.deepEqual(readPassage(toPassageText(p), 'x').sentences, p.sentences);
});

test('a passage and plain text are still read the first way', () => {
  assert.equal(readPassage(DIALOGUE, 'x').fromWordList, false);
  assert.equal(countsLabel(readPassage(DIALOGUE, 'x')), '3 paragraphs · 44 boxes');
  assert.equal(readPassage('王方：你好！\n李明：二十块。', 'x').fromWordList, false);
});
