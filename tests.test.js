// js/core/tests.js: reading test files, marking answers, scores, hints and missed characters.
// The owner's 45 converted tests are not in the repository; set HANZI_TESTS_DIR to a folder of
// them to check every file too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  readTests, questions, maxPoints, normalizeZh, charDistance, compareTyped, markQuestion, hintCap,
  scoreRun, missedWords, missedListText, hintsFor, firstChars, fewerOptions, safePinyin, groupByLesson, formatPoints,
} from '../../js/core/tests.js';

// A made-up test with one question of each kind (not the owner's material).
const SAMPLE = {
  format: 'hanzi-drill-test', version: 1, id: 'sample-t1', set: 1, setName: 'With listening', lesson: 3,
  title: '我喜欢猫', pinyin: 'Wǒ xǐhuan māo', english: 'I like cats', total: 20,
  grammar: [{ name: '喜欢', questions: [1, 3] }],
  parts: [
    { id: '1', name: 'Remember', points: 6, sections: [
      { id: '1A', name: 'Listening 1: words', questions: [
        { n: 1, kind: 'write', points: 2, partial: 1, audio: ['小猫'], answer: '小猫', explain: { pinyin: 'xiǎo māo', en: 'kitten' } },
      ] },
      { id: '1B', name: 'From pinyin and meaning', questions: [
        { n: 2, kind: 'write', points: 1, partial: 0, prompt: { pinyin: 'māo', en: 'cat' }, answer: '猫' },
        { n: 3, kind: 'choice', points: 2, ask: 'Which word completes the sentence?', prompt: { en: 'I like cats.' },
          gap: { before: '我', after: '猫。' }, options: [{ key: 'A', text: '喜欢' }, { key: 'B', text: '是' }, { key: 'C', text: '有' }, { key: 'D', text: '叫' }], answer: 'A',
          explain: { zh: '我喜欢猫。', pinyin: 'Wǒ xǐhuan māo.' } },
        { n: 4, kind: 'truefalse', points: 1, prompt: { en: 'The cat is black.' }, answer: false, explain: { note: 'white: 白' } },
      ] },
    ] },
    { id: '2', name: 'Apply', points: 14, sections: [
      { id: '3A', name: 'Fill the gaps', questions: [
        { n: 1, kind: 'gaps', points: 1, parts: ['我', null, '猫！'], answers: ['喜欢'], full: '我喜欢猫！', explain: { pinyin: 'Wǒ xǐhuan māo!' } },
      ] },
      { id: '3B', name: 'Build the sentence', questions: [
        { n: 2, kind: 'type', points: 2, partial: 1, prompt: { tiles: ['māo', 'wǒ', 'xǐhuan'] }, answers: ['我喜欢猫。', '猫，我喜欢。'], explain: { pinyin: 'Wǒ xǐhuan māo.' } },
      ] },
      { id: '4', name: 'Character sums', questions: [
        { n: 1, kind: 'sum', points: 2, parts: [{ ch: '犭', pinyin: 'quǎn', en: 'dog' }, { ch: '苗', pinyin: 'miáo', en: 'sprout' }], prompt: { en: 'cat' }, answer: '猫', sound: '苗', explain: { pinyin: 'māo' } },
      ] },
      { id: '5', name: 'Find the mistakes', questions: [
        { n: 1, kind: 'fix', points: 2, prompt: { zh: '我喜欢狗们。' }, right: false, answers: ['我喜欢狗。'] },
        { n: 2, kind: 'fix', points: 2, prompt: { zh: '我喜欢狗。' }, right: true, answers: ['我喜欢狗。'] },
      ] },
      { id: '6', name: 'Create', questions: [
        { n: 1, kind: 'free', points: 5, task: 'Write about your pet.', model: { zh: ['我有一只猫。'], pinyin: '', en: '' } },
      ] },
    ] },
  ],
};

const text = JSON.stringify(SAMPLE);

test('readTests reads one test, a bundle, and refuses other files in plain words', () => {
  assert.equal(readTests(text).tests.length, 1);
  assert.deepEqual(readTests(text).problems, []);
  const bundle = JSON.stringify({ format: 'hanzi-drill-tests', tests: [SAMPLE, { ...SAMPLE, id: 'sample-t2' }] });
  assert.equal(readTests(bundle).tests.length, 2);
  assert.match(readTests('hello').problems[0], /not a test file/);
  assert.match(readTests('{"a":1}').problems[0], /not a Hanzi Drill test/);
  const broken = structuredClone(SAMPLE);
  broken.parts[0].sections[1].questions[1].answer = 'Z';
  const r = readTests(JSON.stringify(broken));
  assert.equal(r.tests.length, 1);
  assert.match(r.problems[0], /1B-3 has no right option/);
});

test('questions gives every question a unique id and a label, in order', () => {
  const qs = questions(SAMPLE);
  assert.equal(qs.length, 10);
  assert.equal(new Set(qs.map((q) => q.id)).size, 10);
  assert.deepEqual(qs.slice(0, 3).map((q) => q.label), ['1A-1', '1B-2', '1B-3']);
  assert.equal(maxPoints(SAMPLE), 20);
});

test('typed Chinese is compared without spaces, punctuation or width differences', () => {
  assert.equal(normalizeZh(' 我 喜欢猫。'), '我喜欢猫');
  assert.equal(normalizeZh('猫，我喜欢!'), normalizeZh('猫,我喜欢！'));
  assert.equal(charDistance('我喜欢猫', '我喜欢狗'), 1);
  assert.equal(compareTyped('我喜欢猫', ['我喜欢猫。']).result, 'right');
  assert.equal(compareTyped('猫，我喜欢', ['我喜欢猫。', '猫，我喜欢。']).result, 'right');
  assert.equal(compareTyped('我喜欢狗', ['我喜欢猫。']).result, 'part');
  assert.equal(compareTyped('你好', ['我喜欢猫。']).result, 'wrong');
  assert.equal(compareTyped('', ['我喜欢猫。']).result, 'wrong');
});

test('markQuestion: choice, true/false, writing with one character wrong, typed, gaps', () => {
  const [w1, w2, c, tf, g, t] = questions(SAMPLE);
  assert.deepEqual(markQuestion(c, { pick: 'A' }), { points: 2, max: 2, status: 'right' });
  assert.equal(markQuestion(c, { pick: 'B' }).points, 0);
  assert.equal(markQuestion(c, {}).status, 'empty');
  assert.equal(markQuestion(tf, { pick: false }).status, 'right');
  assert.equal(markQuestion(w1, { chars: [{ ok: true }, { ok: true }] }).points, 2);
  assert.deepEqual(markQuestion(w1, { chars: [{ ok: true }, { ok: false }] }), { points: 1, max: 2, status: 'part' });
  assert.equal(markQuestion(w2, { chars: [{ ok: false }] }).points, 0, 'no partial mark for one character');
  assert.equal(markQuestion(g, { gaps: ['喜欢'] }).status, 'right');
  assert.equal(markQuestion(g, { gaps: ['是'] }).status, 'wrong');
  assert.equal(markQuestion(t, { text: '我喜欢猫' }).points, 2);
  assert.deepEqual(markQuestion(t, { text: '我喜欢狗' }), { points: 1, max: 2, status: 'part' });
});

test('markQuestion: find the mistakes gives 1 for seeing it and 1 for the sentence', () => {
  const qs = questions(SAMPLE);
  const wrongOne = qs.find((q) => q.label === '5-1');
  const rightOne = qs.find((q) => q.label === '5-2');
  assert.equal(markQuestion(wrongOne, { text: '我喜欢狗。' }).points, 2);
  assert.equal(markQuestion(wrongOne, { text: '我喜欢猫们。' }).points, 1);
  assert.equal(markQuestion(wrongOne, { text: '我喜欢狗们。' }).points, 0, 'copied unchanged');
  assert.equal(markQuestion(wrongOne, { right: true }).points, 0);
  assert.equal(markQuestion(rightOne, { right: true }).points, 2);
  assert.equal(markQuestion(rightOne, { text: '我很喜欢狗。' }).points, 0);
});

test('markQuestion: character sums, self-marked writing, hints and a shown answer', () => {
  const qs = questions(SAMPLE);
  const sum = qs.find((q) => q.kind === 'sum');
  assert.equal(markQuestion(sum, { chars: [{ ok: true }], sound: '苗' }).points, 2);
  assert.equal(markQuestion(sum, { chars: [{ ok: true }], sound: '–' }).points, 1);
  const free = qs.find((q) => q.kind === 'free');
  assert.equal(markQuestion(free, { text: '我有猫。' }).status, 'pending');
  assert.equal(markQuestion(free, {}).status, 'empty');
  assert.deepEqual(markQuestion(free, { text: 'x', self: 4 }), { points: 4, max: 5, status: 'self' });
  assert.equal(markQuestion(free, { self: 9 }).points, 5, 'never more than the question is worth');
  const c = qs.find((q) => q.kind === 'choice');
  assert.equal(hintCap(2, 1), 1);
  assert.equal(hintCap(2, 2), 0.5);
  assert.equal(hintCap(2, 0, true), 0);
  assert.deepEqual(markQuestion(c, { pick: 'A', hints: 1 }), { points: 1, max: 2, status: 'part' });
  assert.equal(markQuestion(c, { pick: 'A', shown: true }).points, 0);
});

test('scoreRun adds the parts, counts answers to mark and scores each grammar point', () => {
  const qs = questions(SAMPLE);
  const answers = {};
  answers[qs[0].id] = { chars: [{ ok: true }, { ok: true }] }; // 1A-1, 2 points, n 1
  answers[qs[2].id] = { pick: 'A' }; // 1B-3, 2 points, n 3
  answers[qs[9].id] = { text: '我有一只猫。' }; // free, waits for a mark
  const s = scoreRun(SAMPLE, answers);
  assert.equal(s.points, 4);
  assert.equal(s.max, 20);
  assert.equal(s.pending, 1);
  assert.deepEqual(s.parts.map((p) => [p.points, p.max]), [[4, 6], [0, 14]]);
  // Question numbers repeat between sections in Sets 1 and 2; grammar points are a Set 3 thing,
  // where every number is unique. Here n 1 and n 3 match several questions; the last one counts.
  assert.equal(s.grammar.length, 1);
  assert.equal(formatPoints(7.25), '7.25');
  assert.equal(formatPoints(7), '7');
});

test('missedWords lists the words whose characters were not all right, once each', () => {
  const qs = questions(SAMPLE);
  const answers = { [qs[0].id]: { chars: [{ ok: true }, { ok: false }] }, [qs[1].id]: { chars: [{ ok: true }], hints: 1 } };
  const missed = missedWords(SAMPLE, answers);
  assert.deepEqual(missed.map((w) => w.word), ['小猫', '猫']);
  assert.deepEqual(missed[0].chars, ['猫']);
  assert.equal(missed[1].pinyin, 'māo');
  const txt = missedListText(missed);
  assert.match(txt, /^# Missed in tests\n小猫 \| xiǎo māo \| kitten\n猫 \| māo \| cat\n/);
});

test('hints: pinyin, fewer options, the first character; safe pinyin never gives the answer away', () => {
  const qs = questions(SAMPLE);
  const c = qs.find((q) => q.kind === 'choice');
  assert.deepEqual(hintsFor(c).map((h) => h.kind), ['pinyin', 'fewer']);
  const fewer = fewerOptions(c);
  assert.equal(fewer.length, 2);
  assert.ok(!fewer.includes('A'));
  assert.deepEqual(fewerOptions(c), fewer, 'the same options every time');
  const t = qs.find((q) => q.kind === 'type');
  assert.equal(firstChars(t), '我');
  assert.equal(safePinyin(c), '', 'the pinyin of a gap sentence would give the answer away');
  const mean = { kind: 'choice', prompt: { zh: '我喜欢猫。' }, explain: { zh: '我喜欢猫。', pinyin: 'Wǒ xǐhuan māo.' } };
  assert.equal(safePinyin(mean), 'Wǒ xǐhuan māo.');
  const dictation = qs[0];
  assert.deepEqual(hintsFor(dictation).map((h) => h.kind), ['pinyin', 'outline']);
});

test('groupByLesson puts the sets of a lesson together, lessons in order', () => {
  const g = groupByLesson([{ ...SAMPLE, lesson: 12, set: 3, id: 'c' }, { ...SAMPLE, lesson: 2, set: 1, id: 'a' }, { ...SAMPLE, lesson: 12, set: 1, id: 'b' }]);
  assert.deepEqual(g.map((x) => x.lesson), [2, 12]);
  assert.deepEqual(g[1].tests.map((t) => t.id), ['b', 'c']);
});

const DIR = process.env.HANZI_TESTS_DIR;
test('every converted test file reads without problems and adds up to its total', { skip: !DIR || !existsSync(DIR) }, () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
  assert.ok(files.length > 0);
  for (const f of files) {
    const r = readTests(readFileSync(join(DIR, f), 'utf8'));
    assert.deepEqual(r.problems, [], f);
    for (const t of r.tests) assert.equal(maxPoints(t), t.total, f);
  }
});

test('readTests reads an AI reply in code fences and joins replies of one test', async () => {
  const { readTests } = await import('../../js/core/tests.js');
  const base = { format: 'hanzi-drill-test', version: 1, id: 'x-1', set: 2, lesson: 3, title: '测验', total: 4 };
  const part1 = { ...base, parts: [{ id: '1', name: 'Multiple choice', points: 2, sections: [{ id: '1A', name: 'Words', questions: [{ n: 1, kind: 'choice', points: 2, options: [{ key: 'A', text: '茶' }, { key: 'B', text: '书' }], answer: 'A' }] }] }] };
  const part2 = { ...base, parts: [{ id: '2', name: 'Writing', points: 2, sections: [{ id: '2A', name: 'Phrases', questions: [{ n: 1, kind: 'write', points: 2, prompt: { pinyin: 'chá' }, answer: '茶' }] }] }] };
  const reply = `Here it is:\n\`\`\`json\n${JSON.stringify(part1)}\n\`\`\`\nCONTINUE\n\nNext part:\n\`\`\`\n${JSON.stringify(part2)}\n\`\`\`\n`;
  const r = readTests(reply);
  assert.equal(r.tests.length, 1);
  assert.deepEqual(r.tests[0].parts.map((p) => p.id), ['1', '2']);
  assert.equal(readTests('no json here').tests.length, 0);
});
