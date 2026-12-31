// Basics (入门): the lesson file, the stroke-name table and the quiz makers (js/core/basics.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { charRecord } from '../../js/core/parts.js';
import {
  makeQuiz, lessonProblems, exampleInherited, exampleCaption, recordResult, nextLesson, soundShare, rngFrom, pools, emptyProgress, cleanProgress, QUESTION_TYPES, QUIZ_LENGTH,
} from '../../js/core/basics.js';

const root = new URL('../../', import.meta.url);
const text = (rel) => readFile(new URL(rel, root), 'utf8');

const raw = JSON.parse(await text('data/parts/parts.json'));
const chars = new Map(Object.entries(raw.chars).map(([ch, r]) => [ch, charRecord(r)]));
const lessons = JSON.parse(await text('data/basics/lessons.json'));
const strokeTable = JSON.parse(await text('data/basics/strokes.json'));
const strokeChars = new Set((await text('data/stroke-chars.txt')).split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
const forms = JSON.parse(await text('data/strokes/forms.json'));
const drawable = (p) => strokeChars.has(p) || p in forms;
const blockOf = async (c) => JSON.parse(await text(`data/strokes/${(c.codePointAt(0) >> 8).toString(16)}.json`));

test('the lesson file: seven lessons, every example and question type known', () => {
  assert.equal(lessons.lessons.length, 7);
  assert.deepEqual(lessonProblems(lessons, chars, strokeChars), []);
  for (const l of lessons.lessons) {
    for (const [t] of l.quiz) assert.ok(QUESTION_TYPES.includes(t), t);
    assert.ok(new Set(lessons.lessons.map((x) => x.id)).size === 7);
  }
});

test('the stroke-name table: five classes, each stroke inside its example character', async () => {
  assert.deepEqual(strokeTable.classes.map((c) => c.zh).join(''), '横竖撇点折');
  const ids = new Set();
  for (const s of strokeTable.strokes) {
    assert.ok(!ids.has(s.id), s.id);
    ids.add(s.id);
    for (const k of ['zh', 'py', 'en', 'vi', 'c']) assert.ok(s[k], `${s.id} ${k}`);
    assert.ok(s.cls >= 1 && s.cls <= 5);
    const data = (await blockOf(s.c))[s.c];
    assert.ok(data, s.c);
    assert.ok(s.i >= 0 && s.i < data.s.length, `${s.c} stroke ${s.i}`);
  }
  // Every class 5 stroke changes direction, so its name joins two or more strokes; 提 is class 1, 捺 class 4.
  assert.equal(strokeTable.strokes.find((s) => s.zh === '提').cls, 1);
  assert.equal(strokeTable.strokes.find((s) => s.zh === '捺').cls, 4);
  for (const s of strokeTable.strokes.filter((x) => x.cls === 5)) assert.ok([...s.zh].length >= 2, s.zh);
});

test('stroke counts the lessons rely on', () => {
  assert.equal(chars.get('口').count, 3);
  assert.equal(chars.get('马').count, 3);
  assert.equal(chars.get('十').count, 2);
  assert.equal(chars.get('谢').count, 12);
  // 这: 辶 is written last (strokes 4-6); 医: its frame's last stroke is the last of all.
  assert.deepEqual(chars.get('这').parts.find((p) => p.part === '辶').strokes, [4, 5, 6]);
  assert.ok(chars.get('医').parts[0].strokes.includes(6));
  // 问 is filed under 门, which gives the sound.
  const wen = chars.get('问');
  assert.deepEqual(wen.radical, wen.parts.find((p) => p.part === '门').strokes);
  assert.equal(wen.parts.find((p) => p.part === '门').role, 's');
});

test('exampleInherited and exampleCaption', () => {
  const hao = chars.get('好');
  assert.deepEqual(exampleInherited({ c: '好', parts: true }, hao, 6), [0, 1, 2]);
  assert.deepEqual(exampleInherited({ c: '口', hi: [1] }, chars.get('口'), 3), [0, 2]);
  assert.deepEqual(exampleInherited({ c: '十' }, chars.get('十'), 2), [0, 1]);
  assert.deepEqual(exampleInherited({ c: '汉', radical: true }, chars.get('汉'), 5), chars.get('汉').radical);
  assert.equal(exampleCaption({ c: '国', cap: 'quốc' }, chars.get('国')), 'quốc');
  assert.match(exampleCaption({ c: '国' }, chars.get('国')), /^guó · country/);
});

test('progress: best score, the tick at the pass mark, the next lesson', () => {
  let p = emptyProgress();
  p = recordResult(p, 'chars', 5, 10);
  assert.deepEqual(p.done, []);
  assert.deepEqual(p.best.chars, { right: 5, total: 10 });
  p = recordResult(p, 'chars', 8, 10);
  assert.deepEqual(p.done, ['chars']);
  p = recordResult(p, 'chars', 6, 10);
  assert.deepEqual(p.best.chars, { right: 8, total: 10 });
  assert.equal(nextLesson(lessons.lessons, p).id, 'strokes');
  assert.deepEqual(cleanProgress(null), emptyProgress());
  assert.deepEqual(cleanProgress({ done: ['a', 'a', 3] }).done, ['a']);
});

test('soundShare: the share grows with the level', () => {
  const one = soundShare(chars, 1);
  const six = soundShare(chars, 6);
  assert.ok(one.all > 200 && one.all < 300);
  assert.ok(six.percent > one.percent);
});

test('every lesson makes a full quiz with exactly one right answer per question', () => {
  for (let seed = 1; seed <= 25; seed++) {
    for (const lesson of lessons.lessons) {
      const qs = makeQuiz(lesson, { chars, strokes: strokeTable.strokes, pairs: lessons.pairs, drawable, rng: rngFrom(seed) });
      const want = lesson.quiz.reduce((n, [, k]) => n + k, 0);
      assert.equal(qs.length, want, `${lesson.id} seed ${seed}`);
      assert.ok(qs.length <= QUIZ_LENGTH);
      for (const q of qs) {
        assert.ok(q.prompt, q.type);
        assert.ok(q.options.length >= 3, `${q.type} options`);
        assert.ok(q.answer >= 0 && q.answer < q.options.length);
        const keys = q.options.map((o) => o.key);
        assert.equal(new Set(keys).size, keys.length, `${q.type}: two options alike`);
      }
    }
  }
});

test('the question makers: the right answer is right', () => {
  const ctx = { chars, strokes: strokeTable.strokes, pairs: lessons.pairs, drawable, rng: rngFrom(7) };
  const all = (id) => makeQuiz(lessons.lessons.find((l) => l.id === id), ctx);
  for (const q of all('strokes').filter((x) => x.type === 'count')) {
    const c = q.show.glyph.c;
    assert.equal(q.options[q.answer].text, String(chars.get(c).count));
  }
  for (const q of all('order')) {
    const right = q.options[q.answer].glyph;
    assert.deepEqual(right.orange, [right.upto]); // the next stroke is the one after those written
    for (const o of q.options) assert.ok(o.glyph.orange[0] >= right.upto);
  }
  for (const q of all('making').filter((x) => x.type === 'sound')) {
    const g = q.options[q.answer].glyph;
    const part = chars.get(g.c).parts.find((p) => p.strokes.join() === g.orange.join());
    assert.ok(part && (part.role === 's' || part.role === 'b'), g.c);
    for (const [i, o] of q.options.entries()) {
      if (i === q.answer) continue;
      const p = chars.get(o.glyph.c).parts.find((x) => x.strokes.join() === o.glyph.orange.join());
      assert.equal(p.role, 'm', o.glyph.c);
    }
  }
  for (const q of all('radicals')) {
    const g = q.options[q.answer].glyph;
    assert.deepEqual(g.orange, chars.get(g.c).radical);
    for (const [i, o] of q.options.entries()) if (i !== q.answer) assert.ok(!o.glyph.orange.some((s) => chars.get(o.glyph.c).radical.includes(s)));
  }
  for (const q of all('structure')) {
    const rec = chars.get(q.options[q.answer].kai);
    assert.deepEqual(rec.parts.map((p) => p.part), q.show.parts);
    for (const [i, o] of q.options.entries()) {
      if (i === q.answer) continue;
      assert.notDeepEqual(chars.get(o.kai).parts.map((p) => p.part), q.show.parts);
    }
  }
});

test('pools: HSK 1 and HSK 1-2 characters', () => {
  const p = pools(chars);
  assert.ok(p.hsk1.includes('好'));
  assert.ok(p.hsk12.length > p.hsk1.length);
});
