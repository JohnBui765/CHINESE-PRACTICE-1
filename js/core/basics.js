// Basics (入门): seven lessons on how characters work (data/basics/lessons.json) and the quiz at
// the end of each. Pure: no browser APIs, so Node tests it (tests/unit/basics.test.js).
// Every quiz question is made here from the app's own data: the parts data (data/parts/parts.json,
// read by js/core/parts.js: each character's reading, level, meaning, stroke count, parts with
// their strokes, role and place, and its radical), the stroke-name table (data/basics/strokes.json)
// and the lesson's own facts. Nothing is written by hand per question.

export const QUESTION_TYPES = ['count', 'next', 'nameStroke', 'simpTrad', 'build', 'sound', 'radical', 'kind', 'fact'];
export const DEFAULT_PASS = 0.7;
export const QUIZ_LENGTH = 10;

export const KIND_NAMES = {
  pictures: { zh: '象形', en: 'A picture' },
  signs: { zh: '指事', en: 'A sign' },
  combined: { zh: '会意', en: 'Combined meanings' },
  sound: { zh: '形声', en: 'Meaning and sound' },
};

// The place words of a two-part character (Make Me a Hanzi / animCJK positions in parts.json).
const RELATIONS = {
  LR: { a: 'L', b: 'R', words: ['on the left', 'on the right'] },
  TB: { a: 'T', b: 'B', words: ['on top', 'below'] },
  OI: { a: 'O', b: 'I', words: ['around', 'inside'] },
};

/* ---------- random numbers (seeded, so a test gets the same quiz every time) ---------- */

export function rngFrom(seed = Date.now()) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const range = (n) => Array.from({ length: n }, (_, i) => i);
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/* ---------- examples on a lesson page ---------- */

// The strokes the stroke player draws black for a lesson example; the others are orange.
//   { c, hi: [2, 3] }      strokes 2 and 3 orange
//   { c, parts: true }     the first part black, the rest orange
//   { c, radical: true }   the radical black, the rest orange
//   { c }                  all black
export function exampleInherited(ex, rec, count) {
  const all = range(count);
  if (Array.isArray(ex.hi)) return all.filter((i) => !ex.hi.includes(i));
  if (ex.parts && rec?.parts?.length) return rec.parts[0].strokes.filter((i) => i < count);
  if (ex.radical && rec?.radical?.length) return rec.radical.filter((i) => i < count);
  return all;
}

// What a lesson example's caption says: its own, else the reading and the first meaning.
export function exampleCaption(ex, rec) {
  if (ex.cap) return ex.cap;
  if (!rec) return '';
  const gloss = String(rec.gloss || '').split(/[;(]/)[0].trim();
  return [rec.pinyin, gloss].filter(Boolean).join(' · ');
}

/* ---------- progress (the setting `basics`) ---------- */

export function emptyProgress() {
  return { done: [], best: {} };
}

export function cleanProgress(p) {
  const done = Array.isArray(p?.done) ? p.done.filter((x) => typeof x === 'string') : [];
  const best = p && typeof p.best === 'object' && p.best ? p.best : {};
  return { done: [...new Set(done)], best: { ...best } };
}

// After a quiz: the best score (right answers of total, as { right, total }) and the tick when
// the score reaches the pass mark.
export function recordResult(progress, lessonId, right, total, pass = DEFAULT_PASS) {
  const p = cleanProgress(progress);
  const old = p.best[lessonId];
  if (!old || right / total > old.right / old.total) p.best[lessonId] = { right, total };
  if (total && right / total >= pass && !p.done.includes(lessonId)) p.done.push(lessonId);
  return p;
}

export const passed = (right, total, pass = DEFAULT_PASS) => total > 0 && right / total >= pass;

// The first lesson not yet ticked (or null when all are).
export function nextLesson(lessons, progress) {
  const done = new Set(cleanProgress(progress).done);
  return lessons.find((l) => !done.has(l.id)) || null;
}

/* ---------- numbers for the "How common each kind is" section ---------- */

// The share of the characters of these HSK levels that have a sound part (role s or b).
export function soundShare(chars, maxLevel) {
  let all = 0;
  let sound = 0;
  for (const rec of chars.values()) {
    if (!rec.level || rec.level > maxLevel) continue;
    all++;
    if (rec.parts.some((p) => p.role === 's' || p.role === 'b')) sound++;
  }
  return { all, sound, percent: all ? Math.round((100 * sound) / all) : 0 };
}

/* ---------- the questions ---------- */

// The character pools: HSK 1 for the stroke questions, HSK 1–2 for the parts questions.
export function pools(chars) {
  const hsk1 = [];
  const hsk12 = [];
  for (const [ch, rec] of chars) {
    if (rec.level === 1) hsk1.push(ch);
    if (rec.level === 1 || rec.level === 2) hsk12.push(ch);
  }
  return { hsk1, hsk12 };
}

// Four options with one right answer, shuffled: { options, answer }.
function choices(right, wrongs, rng, n = 4) {
  const seen = new Set([JSON.stringify(right.key ?? right)]);
  const out = [];
  for (const w of wrongs) {
    const k = JSON.stringify(w.key ?? w);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(w);
    if (out.length === n - 1) break;
  }
  if (out.length < n - 1) return null;
  const options = shuffle([right, ...out], rng);
  return { options, answer: options.indexOf(right) };
}

const glyphOpt = (c, opts = {}) => ({ key: `${c}:${JSON.stringify(opts)}`, glyph: { c, ...opts } });
const textOpt = (text, sub = '') => ({ key: text, text, sub });
const kaiOpt = (c) => ({ key: c, kai: c });

const makers = {
  count(ctx, used) {
    const cands = ctx.pool.hsk1.filter((c) => !used.has(c) && ctx.chars.get(c).count >= 2 && ctx.chars.get(c).count <= 12);
    const c = pick(cands, ctx.rng);
    if (!c) return null;
    const n = ctx.chars.get(c).count;
    const wrongs = shuffle([n - 2, n - 1, n + 1, n + 2].filter((x) => x > 0), ctx.rng).map((x) => textOpt(String(x)));
    const ch = choices(textOpt(String(n)), wrongs, ctx.rng);
    return ch && { type: 'count', prompt: 'How many strokes?', show: { glyph: { c } }, ...ch, explain: `${c} has ${n} strokes.`, chars: [c], play: c };
  },

  next(ctx, used) {
    const cands = ctx.pool.hsk1.filter((c) => !used.has(c) && ctx.chars.get(c).count >= 5 && ctx.chars.get(c).count <= 12);
    const c = pick(cands, ctx.rng);
    if (!c) return null;
    const n = ctx.chars.get(c).count;
    const k = 1 + Math.floor(ctx.rng() * (n - 3)); // strokes 0..k-1 are written; k is next
    const later = shuffle(range(n).filter((i) => i > k), ctx.rng).slice(0, 2);
    const right = glyphOpt(c, { upto: k, orange: [k] });
    const ch = choices(right, later.map((i) => glyphOpt(c, { upto: k, orange: [i] })), ctx.rng, 3);
    return ch && { type: 'next', prompt: 'Which stroke comes next?', sub: 'The orange stroke is the one added.', show: { glyph: { c, upto: k, outline: true } }, ...ch, explain: `Stroke ${k + 1} of ${n} in ${c}.`, chars: [c], play: c };
  },

  nameStroke(ctx, used) {
    const table = ctx.strokes.filter((e) => !used.has(`s:${e.id}`));
    const e = pick(table, ctx.rng);
    if (!e) return null;
    used.add(`s:${e.id}`);
    const opt = (s) => ({ key: s.id, text: `${s.zh} ${s.py}`, sub: `${s.vi} · ${s.en}`, zh: s.zh });
    const ch = choices(opt(e), shuffle(ctx.strokes.filter((s) => s.id !== e.id), ctx.rng).map(opt), ctx.rng);
    return ch && { type: 'nameStroke', prompt: 'What is the orange stroke called?', show: { glyph: { c: e.c, orange: [e.i] } }, ...ch, explain: `${e.zh} ${e.py} · ${e.vi} · ${e.en}`, speak: e.zh, chars: [e.c] };
  },

  simpTrad(ctx, used) {
    const pairs = ctx.pairs.filter(([s]) => !used.has(s));
    const pair = pick(pairs, ctx.rng);
    if (!pair) return null;
    const [s, t] = pair;
    const rec = ctx.chars.get(s);
    const ch = choices(kaiOpt(s), shuffle(ctx.pairs.filter(([x]) => x !== s), ctx.rng).map(([x]) => kaiOpt(x)), ctx.rng);
    return ch && { type: 'simpTrad', prompt: 'Which is the simplified form?', sub: 'This is the traditional form.', show: { text: t, font: 'sys' }, ...ch, explain: `${t} is written ${s} in simplified characters${rec ? ` (${rec.pinyin})` : ''}.`, speak: s, chars: [s] };
  },

  build(ctx, used) {
    const two = (c) => {
      const rec = ctx.chars.get(c);
      if (!rec || rec.parts.length !== 2) return null;
      const [a, b] = rec.parts;
      const rel = Object.keys(RELATIONS).find((r) => RELATIONS[r].a === a.pos && RELATIONS[r].b === b.pos);
      if (!rel || a.part === c || b.part === c || !ctx.drawable(a.part) || !ctx.drawable(b.part)) return null;
      return { c, a: a.part, b: b.part, rel };
    };
    const all = ctx.pool.hsk12.map(two).filter(Boolean);
    const t = pick(all.filter((x) => !used.has(x.c)), ctx.rng);
    if (!t) return null;
    // Wrong answers: characters with one of the two parts, then any with the same layout. None
    // may have the same two parts in the same places (that would be a second right answer).
    const clash = (x) => x.a === t.a && x.b === t.b && x.rel === t.rel;
    const sharing = shuffle(all.filter((x) => x.c !== t.c && !clash(x) && (x.a === t.a || x.b === t.b)), ctx.rng);
    const sameRel = shuffle(all.filter((x) => x.c !== t.c && !clash(x) && x.rel === t.rel), ctx.rng);
    const ch = choices(kaiOpt(t.c), [...sharing, ...sameRel].map((x) => kaiOpt(x.c)), ctx.rng);
    const rec = ctx.chars.get(t.c);
    const [wa, wb] = RELATIONS[t.rel].words;
    return ch && { type: 'build', prompt: 'Which character is built like this?', show: { parts: [t.a, t.b], rel: t.rel, words: [wa, wb] }, ...ch, explain: `${t.a} ${wa} and ${t.b} ${wb}: ${t.c} (${rec.pinyin}, ${String(rec.gloss).split(/[;(]/)[0].trim()}).`, speak: t.c, chars: [t.c], play: t.c };
  },

  sound(ctx, used) {
    const withRole = (roles) =>
      ctx.pool.hsk12.flatMap((c) => {
        const rec = ctx.chars.get(c);
        if (rec.parts.length !== 2) return [];
        return rec.parts.filter((p) => roles.includes(p.role) && p.part !== c).map((p) => ({ c, p }));
      });
    const rights = withRole(['s', 'b']).filter((x) => !used.has(x.c));
    const r = pick(rights, ctx.rng);
    if (!r) return null;
    // A wrong option: a character whose orange part gives the meaning only.
    const wrongs = shuffle(withRole(['m']).filter((x) => x.c !== r.c && !ctx.chars.get(x.c).parts.some((p) => p.role === 'b' && p.part === x.p.part)), ctx.rng);
    const ch = choices(glyphOpt(r.c, { orange: r.p.strokes }), wrongs.map((x) => glyphOpt(x.c, { orange: x.p.strokes })), ctx.rng);
    const rec = ctx.chars.get(r.c);
    const partPy = ctx.chars.get(r.p.part)?.pinyin;
    return ch && { type: 'sound', prompt: 'In which character does the orange part give the sound?', ...ch, explain: `${r.c} ${rec.pinyin}: ${r.p.part}${partPy ? ` (${partPy})` : ''} gives the sound.`, speak: r.c, chars: [r.c] };
  },

  radical(ctx, used) {
    const parted = ctx.pool.hsk12.filter((c) => {
      const rec = ctx.chars.get(c);
      return rec.parts.length >= 2 && rec.radical.length && rec.radical.length < rec.count;
    });
    const radicalPart = (c) => {
      const rec = ctx.chars.get(c);
      return rec.parts.find((p) => sameSet(p.strokes, rec.radical));
    };
    const rights = parted.filter((c) => !used.has(c) && radicalPart(c));
    const c = pick(rights, ctx.rng);
    if (!c) return null;
    const wrongs = shuffle(
      parted
        .filter((x) => x !== c)
        .flatMap((x) => {
          const rec = ctx.chars.get(x);
          const other = rec.parts.find((p) => !p.strokes.some((i) => rec.radical.includes(i)));
          return other ? [glyphOpt(x, { orange: other.strokes })] : [];
        }),
      ctx.rng,
    );
    const rp = radicalPart(c);
    const ch = choices(glyphOpt(c, { orange: ctx.chars.get(c).radical }), wrongs, ctx.rng);
    return ch && { type: 'radical', prompt: 'In which character is the orange part the radical?', ...ch, explain: `${c} is filed under the radical ${rp.part}.`, speak: c, chars: [c] };
  },

  kind(ctx, used, lesson) {
    const items = Object.entries(lesson.kinds || {}).flatMap(([kind, cs]) => [...cs].map((c) => ({ c, kind })));
    const t = pick(items.filter((x) => !used.has(x.c)), ctx.rng);
    if (!t) return null;
    const opt = (k) => ({ key: k, text: KIND_NAMES[k].en, sub: KIND_NAMES[k].zh, zh: KIND_NAMES[k].zh });
    const ch = choices(opt(t.kind), shuffle(Object.keys(KIND_NAMES).filter((k) => k !== t.kind), ctx.rng).map(opt), ctx.rng);
    const rec = ctx.chars.get(t.c);
    return ch && { type: 'kind', prompt: 'How was this character made?', show: { glyph: { c: t.c } }, ...ch, explain: `${t.c}${rec ? ` ${rec.pinyin}` : ''}: ${KIND_NAMES[t.kind].en.toLowerCase()} (${KIND_NAMES[t.kind].zh}).`, speak: t.c, chars: [t.c], play: t.c };
  },

  fact(ctx, used, lesson) {
    const facts = (lesson.facts || []).filter((f) => !used.has(`f:${f.q}`));
    const f = pick(facts, ctx.rng);
    if (!f) return null;
    used.add(`f:${f.q}`);
    const ch = choices(textOpt(f.a), shuffle(f.o, ctx.rng).map((o) => textOpt(o)), ctx.rng);
    return ch && { type: 'fact', prompt: f.q, ...ch, explain: f.why || '', chars: [] };
  },
};

// The quiz of one lesson: its `quiz` list ([[type, count], ...]) in order, then shuffled.
// ctx = { chars: Map char -> record, strokes: stroke-name table, pairs: [[simplified,
// traditional]], drawable(part) -> bool, rng }. A question type that runs out of material
// gives fewer questions.
export function makeQuiz(lesson, ctx) {
  const used = new Set();
  const full = { ...ctx, pool: ctx.pool || pools(ctx.chars), drawable: ctx.drawable || (() => true) };
  const out = [];
  for (const [type, count] of lesson.quiz || []) {
    const make = makers[type];
    if (!make) continue;
    for (let k = 0; k < count; k++) {
      const q = make(full, used, lesson);
      if (!q) break;
      for (const c of q.chars || []) used.add(c);
      out.push(q);
    }
  }
  return shuffle(out, full.rng);
}

/* ---------- checks of the lesson file (used by the tests) ---------- */

// Problems in the lesson file, as strings ([] = fine). chars: the parts data; strokeCount(c).
export function lessonProblems(data, chars, strokeChars) {
  const problems = [];
  const has = (c) => chars.has(c) && strokeChars.has(c);
  for (const lesson of data.lessons || []) {
    for (const key of ['id', 'title', 'zh', 'py', 'vi']) if (!lesson[key]) problems.push(`${lesson.id}: no ${key}`);
    for (const s of lesson.sections || []) {
      if (!s.title || !Array.isArray(s.text) || !s.text.length) problems.push(`${lesson.id}: a section without a title or text`);
      for (const ex of s.ex || []) {
        const rec = chars.get(ex.c);
        if (!has(ex.c)) {
          problems.push(`${lesson.id}: ${ex.c} has no data`);
          continue;
        }
        if (ex.hi && ex.hi.some((i) => i < 0 || i >= rec.count)) problems.push(`${lesson.id}: ${ex.c} has no stroke ${ex.hi}`);
        if (ex.parts && rec.parts.length < 2) problems.push(`${lesson.id}: ${ex.c} has fewer than two parts`);
        if (ex.radical && !rec.radical.length) problems.push(`${lesson.id}: ${ex.c} has no radical marked`);
      }
    }
    for (const c of lesson.write || '') if (!has(c)) problems.push(`${lesson.id}: ${c} (write) has no data`);
    for (const [type, n] of lesson.quiz || []) {
      if (!QUESTION_TYPES.includes(type)) problems.push(`${lesson.id}: unknown question type ${type}`);
      if (!(n > 0)) problems.push(`${lesson.id}: ${type} has no count`);
    }
    for (const f of lesson.facts || []) {
      if (!f.q || !f.a || !Array.isArray(f.o) || f.o.length < 3 || f.o.includes(f.a)) problems.push(`${lesson.id}: fact "${f.q}" needs one answer and three other options`);
    }
    for (const cs of Object.values(lesson.kinds || {})) for (const c of cs) if (!has(c)) problems.push(`${lesson.id}: ${c} (kinds) has no data`);
  }
  for (const [s] of data.pairs || []) if (!chars.has(s)) problems.push(`pair ${s} not in the parts data`);
  return problems;
}
