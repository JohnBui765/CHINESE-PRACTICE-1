// Tests (the Tests screen): reading a test file, the questions in order, marking an answer, the
// score of a run, the grammar points and the characters that were missed. No browser APIs, so
// Node can test it (tests/unit/tests.test.js).
//
// A test file is JSON in the format "hanzi-drill-test" (one test) or "hanzi-drill-tests"
// ({ tests: [...] }, several). The owner's HSK 1 unit tests (three sets for Bài 1–15) were
// converted from their PDFs into this format. docs/tests.md describes every field.

export const FORMAT = 'hanzi-drill-test';
export const BUNDLE = 'hanzi-drill-tests';
export const KINDS = ['choice', 'truefalse', 'write', 'type', 'gaps', 'fix', 'sum', 'own', 'free'];
// Kinds that the learner marks with the model answer in view (no right answer to compare with).
export const SELF_MARKED = new Set(['own', 'free']);
// Each hint halves what the question can still earn; showing the answer leaves nothing.
export const HINT_FACTOR = 0.5;

const PUNCT = /[\s\u3000-\u303f\uff00-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65.,!?;:'"“”‘’…—–\-()（）·]/g;
const CJK = /[\u3400-\u9fff\u3007]/;

/* ---------- reading ---------- */

// Reads the text of a test file. Returns { tests, problems }: problems are plain sentences for
// the owner ("Question 2A-3 has no answer"); a test with problems is still returned when it can
// be taken, and left out when it cannot.
export function readTests(text) {
  const blocks = jsonBlocks(text);
  if (!blocks.length) return { tests: [], problems: ['This is not a test file (it is not JSON).'] };
  const list = [];
  for (const data of blocks) {
    if (data && data.format === BUNDLE && Array.isArray(data.tests)) list.push(...data.tests);
    else list.push(data);
  }
  const tests = [];
  const problems = [];
  for (const t of mergeParts(list)) {
    const p = checkTest(t);
    if (p.fatal) problems.push(p.fatal);
    else {
      tests.push(t);
      problems.push(...p.problems.map((x) => `${testLabel(t)}: ${x}`));
    }
  }
  if (!tests.length && !problems.length) problems.push('This file has no tests in it.');
  return { tests, problems };
}

// The JSON values in a text: the whole text, or else every code block (an AI's reply, which may
// have text around its blocks). Blocks that are not JSON are skipped.
export function jsonBlocks(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '').trim();
  try {
    return [JSON.parse(clean)];
  } catch {
    /* an AI reply: read its code blocks */
  }
  const out = [];
  const fence = /(^|\n)\s*(```|~~~)[^\n]*\n([\s\S]*?)\n\s*\2/g;
  let m;
  while ((m = fence.exec(clean))) {
    try {
      out.push(JSON.parse(m[3]));
    } catch {
      /* not JSON */
    }
  }
  if (!out.length) {
    // No fences: the text from the first { to the last }.
    const a = clean.indexOf('{');
    const b = clean.lastIndexOf('}');
    if (a >= 0 && b > a) {
      try {
        out.push(JSON.parse(clean.slice(a, b + 1)));
      } catch {
        /* not JSON */
      }
    }
  }
  return out;
}

// A long test can come in several replies, each a test with the same id holding the next parts
// or sections: they are joined into one test, in order.
export function mergeParts(list) {
  const byId = new Map();
  const out = [];
  for (const t of list) {
    if (!t || typeof t !== 'object' || !t.id || !byId.has(t.id)) {
      if (t && t.id) byId.set(t.id, t);
      out.push(t);
      continue;
    }
    const first = byId.get(t.id);
    first.parts = Array.isArray(first.parts) ? first.parts : [];
    for (const part of Array.isArray(t.parts) ? t.parts : []) {
      const same = first.parts.find((p) => p && part && String(p.id) === String(part.id));
      if (!same) {
        first.parts.push(part);
        continue;
      }
      same.sections = Array.isArray(same.sections) ? same.sections : [];
      for (const sec of Array.isArray(part.sections) ? part.sections : []) {
        const had = same.sections.find((x) => x && sec && String(x.id) === String(sec.id));
        if (had) had.questions = [...(had.questions || []), ...(sec.questions || [])].filter((q, i, all) => all.findIndex((o) => o && q && o.n === q.n) === i);
        else same.sections.push(sec);
      }
    }
    if (Array.isArray(t.grammar)) first.grammar = [...(first.grammar || []), ...t.grammar];
  }
  return out;
}

export function testLabel(t) {
  const lesson = t && t.lesson ? `Bài ${t.lesson}` : '';
  const set = t && t.set ? `test ${t.set}` : '';
  return [lesson, set].filter(Boolean).join(', ') || (t && t.title) || 'A test';
}

// { fatal } when the test cannot be used, else { problems }.
export function checkTest(t) {
  if (!t || typeof t !== 'object' || t.format !== FORMAT) return { fatal: 'This file is not a Hanzi Drill test.' };
  if (typeof t.id !== 'string' || !t.id) return { fatal: `${testLabel(t)} has no id.` };
  if (!Array.isArray(t.parts) || !t.parts.length) return { fatal: `${testLabel(t)} has no questions.` };
  const problems = [];
  let count = 0;
  for (const q of questions(t)) {
    count++;
    const why = questionProblem(q);
    if (why) problems.push(`question ${q.label} ${why}`);
  }
  if (!count) return { fatal: `${testLabel(t)} has no questions.` };
  return { problems };
}

function questionProblem(q) {
  if (!KINDS.includes(q.kind)) return `is of an unknown kind (${q.kind})`;
  if (!(q.points >= 0)) return 'has no points';
  switch (q.kind) {
    case 'choice':
      if (!Array.isArray(q.options) || q.options.length < 2) return 'has fewer than two options';
      if (!q.options.some((o) => o.key === q.answer)) return 'has no right option';
      return '';
    case 'truefalse':
      return typeof q.answer === 'boolean' ? '' : 'has no true/false answer';
    case 'write':
      return q.answer && CJK.test(q.answer) ? '' : 'has no characters to write';
    case 'sum':
      return q.answer && q.sound ? '' : 'has no character or sound part';
    case 'gaps':
      return Array.isArray(q.parts) && Array.isArray(q.answers) && q.answers.length && q.parts.filter((p) => p === null).length === q.answers.length ? '' : 'has gaps that do not match its answers';
    case 'type':
    case 'fix':
      return Array.isArray(q.answers) && q.answers.length ? '' : 'has no answer';
    default:
      return '';
  }
}

/* ---------- the questions in order ---------- */

// Every question with where it is: { ...q, id, label, partIndex, sectionIndex, part, section }.
// id is unique in the test ("1A-3"; Set 3 numbers its questions 1–45, so "1–6-3" there).
export function questions(test) {
  const out = [];
  (test.parts || []).forEach((part, partIndex) => {
    (part.sections || []).forEach((section, sectionIndex) => {
      (section.questions || []).forEach((q) => {
        const label = section.id && !/–/.test(section.id) ? `${section.id}-${q.n}` : String(q.n);
        out.push({ ...q, id: `${partIndex}.${sectionIndex}.${q.n}`, label, partIndex, sectionIndex, part, section });
      });
    });
  });
  return out;
}

export function maxPoints(test) {
  return questions(test).reduce((sum, q) => sum + (Number(q.points) || 0), 0);
}

/* ---------- comparing Chinese answers ---------- */

// Full-width and half-width forms the same, spaces and punctuation left out: a learner typing
// on a phone should not lose a point for 。 against . or a missing final ！.
export function normalizeZh(s) {
  return String(s || '')
    .normalize('NFKC')
    .replace(PUNCT, '')
    .replace(/[ \t\r\n]/g, '');
}

// The number of characters to add, remove or change to turn a into b (Levenshtein).
export function charDistance(a, b) {
  const x = [...a];
  const y = [...b];
  let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length];
}

// Compares a typed answer with the right ones: 'right' (one of them, punctuation and spaces
// aside), 'part' (one character away from one of them), or 'wrong'. closest = the right answer
// nearest to what was typed, to show beside it.
export function compareTyped(typed, answers) {
  const t = normalizeZh(typed);
  let best = null;
  for (const a of answers || []) {
    const d = charDistance(t, normalizeZh(a));
    if (!best || d < best.d) best = { d, a };
  }
  if (!t || !best) return { result: 'wrong', closest: best ? best.a : '' };
  if (best.d === 0) return { result: 'right', closest: best.a };
  if (best.d === 1 && t.length >= 2) return { result: 'part', closest: best.a };
  return { result: 'wrong', closest: best.a };
}

/* ---------- marking one question ---------- */

// What the hints have left: each hint halves it, the answer shown leaves nothing.
export function hintCap(points, hints = 0, shown = false) {
  if (shown) return 0;
  return points * Math.pow(HINT_FACTOR, Math.max(0, hints));
}

// Marks one answer. a = the answer as the runner keeps it:
//   choice     { pick: 'B' }
//   truefalse  { pick: true }
//   write      { chars: [{ ch, ok, mistakes, gaveUp }] }
//   type, own  { text: '…' }
//   gaps       { gaps: ['们', …] }
//   fix        { right: true } (ticked as right) or { text: '…' } (rewritten)
//   sum        { chars: [{ ch, ok, … }], sound: '令' }
//   free       { text: '…' }
// plus, for any kind: hints (number used), shown (the answer was shown), self (points the learner
// gave on review: overrides the mark), skipped.
// Returns { points, max, status }: status 'right' | 'part' | 'wrong' | 'self' (marked by the
// learner) | 'pending' (waits for the learner's mark) | 'empty' (not answered).
export function markQuestion(q, a = {}) {
  const max = Number(q.points) || 0;
  const cap = hintCap(max, a.hints || 0, !!a.shown);
  if (a.self !== undefined && a.self !== null) {
    const pts = clampPoints(Number(a.self), max);
    return { points: Math.min(pts, cap), max, status: 'self' };
  }
  if (SELF_MARKED.has(q.kind)) {
    return { points: 0, max, status: hasText(a) ? 'pending' : 'empty' };
  }
  let raw = 0;
  let status = 'wrong';
  switch (q.kind) {
    case 'choice':
    case 'truefalse': {
      if (a.pick === undefined || a.pick === null) return { points: 0, max, status: 'empty' };
      if (a.pick === q.answer) {
        raw = max;
        status = 'right';
      }
      break;
    }
    case 'write': {
      const chars = a.chars || [];
      if (!chars.length) return { points: 0, max, status: 'empty' };
      const wrong = [...q.answer].filter((ch, i) => !(chars[i] && chars[i].ok)).length;
      if (wrong === 0) {
        raw = max;
        status = 'right';
      } else if (wrong === 1 && q.partial) {
        raw = Number(q.partial);
        status = 'part';
      }
      break;
    }
    case 'type': {
      if (!hasText(a)) return { points: 0, max, status: 'empty' };
      const c = compareTyped(a.text, q.answers);
      if (c.result === 'right') {
        raw = max;
        status = 'right';
      } else if (c.result === 'part' && q.partial) {
        raw = Number(q.partial);
        status = 'part';
      }
      break;
    }
    case 'gaps': {
      const typed = a.gaps || [];
      if (!typed.some((g) => normalizeZh(g))) return { points: 0, max, status: 'empty' };
      const ok = q.answers.every((ans, i) => normalizeZh(typed[i]) === normalizeZh(ans));
      if (ok) {
        raw = max;
        status = 'right';
      }
      break;
    }
    case 'fix': {
      // 1 point for seeing whether there is a mistake, 1 for the right sentence (the PDF's rule).
      if (a.right === undefined && !hasText(a)) return { points: 0, max, status: 'empty' };
      const half = max / 2;
      if (q.right) {
        if (a.right === true) raw = max;
        else if (hasText(a) && compareTyped(a.text, q.answers).result === 'right') raw = half; // rewrote a right sentence
      } else if (a.right !== true && hasText(a)) {
        const c = compareTyped(a.text, q.answers).result;
        raw = c === 'right' ? max : half; // saw the mistake; the sentence right or not
        if (normalizeZh(a.text) === normalizeZh(q.prompt && q.prompt.zh)) raw = 0; // copied it unchanged
      }
      status = raw === max ? 'right' : raw > 0 ? 'part' : 'wrong';
      break;
    }
    case 'sum': {
      const charOk = !!(a.chars && a.chars[0] && a.chars[0].ok);
      const soundOk = a.sound !== undefined && a.sound === q.sound;
      if (!a.chars && a.sound === undefined) return { points: 0, max, status: 'empty' };
      raw = (charOk ? max / 2 : 0) + (soundOk ? max / 2 : 0);
      status = raw === max ? 'right' : raw > 0 ? 'part' : 'wrong';
      break;
    }
    default:
      break;
  }
  const points = Math.min(raw, cap);
  if (points < raw && status === 'right') status = 'part';
  return { points, max, status };
}

function hasText(a) {
  return !!(a && typeof a.text === 'string' && a.text.trim());
}

function clampPoints(n, max) {
  if (!(n >= 0)) return 0;
  return Math.min(max, Math.round(n * 2) / 2);
}

// Kinds whose mark the learner can change on review ("Mark it right"): a typed answer may be
// right in a way the key does not list.
export function canOverride(q) {
  return ['type', 'gaps', 'fix'].includes(q.kind);
}

/* ---------- a whole run ---------- */

// The score of a run: { points, max, pending, parts: [{ name, points, max }], grammar: [...] }.
// pending = how many answers still wait for the learner's own mark.
export function scoreRun(test, answers = {}) {
  const qs = questions(test);
  const parts = (test.parts || []).map((p) => ({ name: p.name, points: 0, max: 0 }));
  let points = 0;
  let max = 0;
  let pending = 0;
  const byNumber = new Map();
  for (const q of qs) {
    const m = markQuestion(q, answers[q.id]);
    parts[q.partIndex].points += m.points;
    parts[q.partIndex].max += m.max;
    points += m.points;
    max += m.max;
    if (m.status === 'pending') pending++;
    byNumber.set(q.n, m);
  }
  // Set 3 lists the questions of each grammar point by number (they are numbered 1–45).
  const grammar = (test.grammar || [])
    .filter((g) => Array.isArray(g.questions) && g.questions.length)
    .map((g) => {
      let gp = 0;
      let gm = 0;
      for (const n of g.questions) {
        const m = byNumber.get(n);
        if (m) {
          gp += m.points;
          gm += m.max;
        }
      }
      return { name: g.name, zh: g.zh || '', points: gp, max: gm };
    });
  return { points, max, pending, parts, grammar };
}

// Formats points: 7, 7.5, 7.25.
export function formatPoints(n) {
  return String(Math.round(n * 100) / 100);
}

/* ---------- what was missed ---------- */

// The words with characters to write again: every write and sum question whose characters were
// not all right. [{ word, pinyin, meaning, chars }] in test order, each word once.
export function missedWords(test, answers = {}) {
  const out = [];
  const seen = new Set();
  for (const q of questions(test)) {
    if (q.kind !== 'write' && q.kind !== 'sum') continue;
    const a = answers[q.id] || {};
    const chars = q.kind === 'write' ? [...q.answer] : [q.answer];
    const helped = !!(a.shown || a.hints);
    const wrong = chars.filter((ch, i) => helped || !(a.chars && a.chars[i] && a.chars[i].ok));
    if (!wrong.length || seen.has(q.answer)) continue;
    seen.add(q.answer);
    const pinyin = (q.prompt && q.prompt.pinyin) || (q.explain && q.explain.pinyin) || '';
    const meaning = (q.prompt && q.prompt.en) || (q.explain && q.explain.en) || '';
    out.push({ word: q.answer, pinyin, meaning, chars: wrong });
  }
  return out;
}

// A lesson list ("# Missed in tests") made from missed words, in Hanzi Grid's lesson format, so
// the usual lists, stroke order and spaced repetition can drill them.
export function missedListText(words, name = 'Missed in tests') {
  const lines = [`# ${name}`];
  for (const w of words) lines.push([w.word, w.pinyin, w.meaning].map((x) => String(x || '').replace(/\|/g, '/')).join(' | '));
  return `${lines.join('\n')}\n`;
}

/* ---------- hints ---------- */

// The hints a question offers, in order. Each is { kind, label }; the runner shows them one by
// one. 'pinyin' shows the pinyin of the answer or sentence, 'start' the first character(s),
// 'fewer' takes away wrong options, 'outline' shows the character's outline, 'passage' the
// pinyin of the reading text, 'english' its English, 'heard' the words of the recording.
export function hintsFor(q) {
  const ex = q.explain || {};
  const out = [];
  switch (q.kind) {
    case 'choice': {
      if (q.audio && q.audio.length) out.push({ kind: 'heard', label: 'Show the words you heard' });
      else if (ex.pinyin && !(q.options || []).every((o) => /^[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü' ]+$/.test(o.text))) out.push({ kind: 'pinyin', label: 'Show the pinyin' });
      if ((q.options || []).length > 2) out.push({ kind: 'fewer', label: 'Take away a wrong option' });
      break;
    }
    case 'truefalse':
      out.push({ kind: 'passage', label: 'Show the pinyin of the text' });
      out.push({ kind: 'english', label: 'Show the English of the text' });
      break;
    case 'write':
      if (q.audio && ex.pinyin) out.push({ kind: 'pinyin', label: 'Show the pinyin' });
      out.push({ kind: 'outline', label: 'Show the outline' });
      break;
    case 'sum':
      if (ex.pinyin) out.push({ kind: 'pinyin', label: 'Show the pinyin' });
      out.push({ kind: 'outline', label: 'Show the outline' });
      break;
    case 'type':
    case 'gaps':
    case 'fix':
    case 'own':
      if (ex.pinyin && q.kind !== 'own') out.push({ kind: 'pinyin', label: 'Show the pinyin' });
      if (q.kind !== 'own') out.push({ kind: 'start', label: 'Show the first character' });
      break;
    default:
      break;
  }
  return out;
}

// The first character of the answer of a typed question (the 'start' hint).
export function firstChars(q) {
  const a = q.kind === 'gaps' ? (q.answers || [])[0] : (q.answers || [])[0];
  const ch = [...String(a || '')].find((c) => CJK.test(c));
  return ch || '';
}

// Which wrong options the 'fewer' hint takes away (for 4 options: two; for 3: one), always the
// same ones for the same question.
export function fewerOptions(q) {
  const wrong = (q.options || []).filter((o) => o.key !== q.answer).map((o) => o.key);
  const n = (q.options || []).length >= 4 ? 2 : 1;
  let seed = 0;
  for (const c of String(q.id || q.n || '')) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const out = [];
  const pool = wrong.slice();
  while (out.length < n && pool.length > 1) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    out.push(pool.splice(seed % pool.length, 1)[0]);
  }
  return out;
}

// Pinyin that can be shown with the Pinyin switch without giving the answer away: the reading
// text's, and the sentence of a "What does it mean?" question.
export function safePinyin(q) {
  const ex = q.explain || {};
  if (q.kind === 'choice' && q.prompt && q.prompt.zh && ex.zh === q.prompt.zh && ex.pinyin) return ex.pinyin;
  return '';
}

/* ---------- a list of tests ---------- */

// Groups tests for the Tests screen: [{ lesson, title, tests: [...] }] by lesson, sets in order.
export function groupByLesson(tests) {
  const map = new Map();
  for (const t of tests) {
    const key = t.lesson || 0;
    if (!map.has(key)) map.set(key, { lesson: key, title: t.title || '', english: t.english || '', tests: [] });
    map.get(key).tests.push(t);
  }
  const out = [...map.values()].sort((a, b) => (a.lesson || 999) - (b.lesson || 999));
  for (const g of out) g.tests.sort((a, b) => (a.set || 0) - (b.set || 0) || String(a.id).localeCompare(String(b.id)));
  return out;
}
