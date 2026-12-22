// Character families (字族): which characters are built on which part, and how. Pure (no browser
// APIs): the build tool (tools/make-parts.mjs), the app (js/data/parts.js, js/ui/family.js) and
// the tests use it.
//
// The parts come from animCJK's "acjk" decompositions, which also say which strokes belong to
// which part: 请⿰讠.2青8 = the first 2 strokes are 讠, the next 8 are 青. That is what lets the
// app draw the part a character inherits in black and the new part in orange.
import { fold, pinyinLetters } from './lists.js';

/* ---------- reading an acjk decomposition ---------- */

// An ideographic description character and how many parts follow it.
const ARITY = { '⿰': 2, '⿱': 2, '⿲': 3, '⿳': 3, '⿴': 2, '⿵': 2, '⿶': 2, '⿷': 2, '⿸': 2, '⿹': 2, '⿺': 2, '⿻': 2 };

// Where a direct part sits, from the layout and its place in it: L(eft), R(ight), T(op),
// B(ottom), M(iddle), O(uter frame), I(nside), X (overlapping). Only 阝 needs it today: on the
// left it is the "mound" radical (左耳旁), on the right the "city" radical (右耳旁).
function slotOf(idc, k) {
  if (idc === '⿰') return k === 0 ? 'L' : 'R';
  if (idc === '⿲') return ['L', 'M', 'R'][k];
  if (idc === '⿱') return k === 0 ? 'T' : 'B';
  if (idc === '⿳') return ['T', 'M', 'B'][k];
  if (idc === '⿻') return 'X';
  return k === 0 ? 'O' : 'I';
}

const isDigit = (c) => c !== undefined && c >= '0' && c <= '9';

// Reads one acjk decomposition (see animCJK's README, "Decomposition system").
// Returns { total, parts: [{ part, strokes: [indexes], pos }], radical: [indexes] } with the character's direct parts
// in writing order (a part written in pieces, such as 丁 in 可, is one part with all its
// strokes), or null when the text cannot be read. `total` = the number of strokes it describes.
//   可⿹丁:1口.3丁:1 → 丁 [0, 4], 口 [1, 2, 3]
// `radical` = the strokes of the part marked as the radical ([] when the whole character is one,
// or none is marked): the word page draws them black and the rest orange.
// Marks: "." = the part is the radical; ":" = one piece of a part written in
// pieces ("::" = it shares its strokes with the part that follows); "~" = two characters for one
// part; a letter after ":" tells two split copies of one part apart.
export function parseAcjk(acjk) {
  const t = [...String(acjk ?? '')];
  if (t.length < 2) return null;
  let i = 1; // t[0] is the character itself
  let next = 0; // the next stroke number
  const owned = new Map(); // part -> Set of stroke numbers
  const direct = []; // direct parts in order: { part, pos }
  const opened = new Map(); // a part written in pieces -> the named parts around its first piece
  let radical = ''; // the part marked "." (the character's radical, 部首), at any depth

  const give = (names, strokes) => {
    for (const name of names) {
      if (!owned.has(name)) owned.set(name, new Set());
      for (const s of strokes) owned.get(name).add(s);
    }
  };

  // One part at t[i]. around: the named parts it is inside; pos: its slot when it is a direct
  // part of the character. Returns its strokes and whether it was a later piece of a split part
  // (such a piece does not count as one of its layout's parts).
  function part(around, pos) {
    if (ARITY[t[i]]) return { strokes: layout(around, pos), later: false };
    const names = [t[i++]];
    if (t[i] === '\\') i++;
    if (t[i] === '~') {
      i++;
      names.push(t[i++]);
    }
    if (t[i] === '.') {
      i++;
      if (!radical) radical = names[0];
    }
    let split = false;
    let shared = false;
    let letter = '';
    if (t[i] === ':') {
      split = true;
      i++;
      if (t[i] === ':') {
        shared = true;
        i++;
      }
      if (/[a-z]/.test(t[i] || '')) letter = t[i++];
    }
    const key = names[0] + letter;
    const later = split && opened.has(key);
    const outer = later ? opened.get(key) : around;
    if (split && !later) opened.set(key, around);
    if (!outer.length && !later && !direct.some((d) => d.part === names[0])) direct.push({ part: names[0], pos });

    let strokes = [];
    if (shared) {
      // "水::手.:1": 水 and the part after it (a part of its own, beside 水) share strokes.
      strokes = part(around, pos).strokes;
    } else if (isDigit(t[i])) {
      let n = '';
      while (isDigit(t[i])) n += t[i++];
      for (let k = 0; k < Number(n); k++) strokes.push(next++);
    } else if (i < t.length) {
      strokes = part([...outer, ...names], pos).strokes; // its own decomposition follows
    }
    give([...names, ...outer], strokes);
    return { strokes, later };
  }

  // A layout character and its parts. A later piece of a split part does not count.
  function layout(around, pos) {
    const idc = t[i++];
    const want = ARITY[idc];
    const strokes = [];
    let count = 0;
    while (i < t.length && count < want) {
      const r = part(around, pos || (around.length ? '' : slotOf(idc, count)));
      strokes.push(...r.strokes);
      if (!r.later) count++;
    }
    return strokes;
  }

  try {
    if (t[i] === '.') i++; // the whole character is a radical
    if (isDigit(t[i])) {
      let n = '';
      while (isDigit(t[i])) n += t[i++];
      return { total: Number(n), parts: [], radical: [] };
    }
    // Usually one layout; a few entries are a plain sequence of parts (衣.亠2𧘇4), and a layout
    // can be followed by later pieces of split parts (成⿵戊⿰戈.:1丿1𠃌1戈.:3).
    while (i < t.length) part([], '');
  } catch {
    return null;
  }
  return {
    total: next,
    parts: direct.map((d) => ({ part: d.part, strokes: [...(owned.get(d.part) || [])].sort((a, b) => a - b), pos: d.pos || '' })),
    radical: radical ? [...(owned.get(radical) || [])].sort((a, b) => a - b) : [],
  };
}

/* ---------- stroke numbers, written compactly ---------- */

// [0, 1, 2, 7] → "0-2,7"
export function packStrokes(list) {
  const out = [];
  for (let k = 0; k < list.length; k++) {
    let end = k;
    while (end + 1 < list.length && list[end + 1] === list[end] + 1) end++;
    out.push(end > k ? `${list[k]}-${list[end]}` : String(list[k]));
    k = end;
  }
  return out.join(',');
}

// "0-2,7" → [0, 1, 2, 7]
export function unpackStrokes(text) {
  const out = [];
  for (const piece of String(text ?? '').split(',')) {
    if (!piece) continue;
    const [a, b] = piece.split('-').map(Number);
    for (let k = a; k <= (Number.isFinite(b) ? b : a); k++) out.push(k);
  }
  return out;
}

/* ---------- does the sound come along? ---------- */

const INITIAL = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])/;

// The rhyme of a syllable: its final without the glide at its start and without the tone, so
// syllables that sound alike at the end compare equal: yuán and wán both give "an", mén and wèn
// "en", qīng and jīng "ing". Takes the first syllable of `pinyin`. Inside, v stands for ü.
export function rhyme(pinyin) {
  let s = String(pinyin ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/u\u0308/g, 'v') // ü, with or without a tone mark
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/u:/g, 'v')
    .trim()
    .split(/[^a-z]/)[0];
  if (!s) return '';
  const initial = s.match(INITIAL);
  if (initial) {
    s = s.slice(initial[0].length);
    if (/[jqx]/.test(initial[0])) s = s.replace(/^u/, 'v'); // ju, qu, xu are jü, qü, xü
  } else {
    s = s.replace(/^yu/, 'v').replace(/^yi/, 'i').replace(/^y/, 'i').replace(/^wu/, 'u').replace(/^w/, 'u');
  }
  // The short spellings of four finals.
  s = s.replace(/^iu$/, 'iou').replace(/^ui$/, 'uei').replace(/^un$/, 'uen').replace(/^vn$/, 'ven');
  // -ie and -üe share their vowel (ê), which is not the e of kě.
  if (s === 'ie' || s === 've') return 'ê';
  // Otherwise the glide (i, u, ü before another vowel) does not change the rhyme: -uan, -üan, -an.
  return s.length > 1 ? s.replace(/^[iuv](?=[aeo])/, '') : s;
}

// The owner's rule for blue pinyin: the parent is the child's sound part AND the modern
// pinyin keeps the rhyme (白 bái → 拍 pāi yes; 白 bái → 怕 pà no, though 白 is its sound part).
export function sameRhyme(a, b) {
  const x = rhyme(a);
  return x !== '' && x === rhyme(b);
}

/* ---------- the data the app ships (data/parts/parts.json) ---------- */

// 阝 is two radicals: on the left the mound (阜), on the right the city (邑).
export function familyKey(part, pos) {
  if (part !== '阝') return part;
  return pos === 'L' ? '阝L' : '阝R';
}

// The character (or side form) a family key draws: 阝L → 阝.
export const keyGlyph = (key) => (key === '阝L' || key === '阝R' ? '阝' : key);

// What parts.json holds for one character: [pinyin, level, gloss, strokes, parts, radical], parts =
// [[part, strokes "0-1", role, pos], ...]; role: m(eaning), s(ound), b(oth) or "" (not known).
export function charRecord(raw) {
  if (!Array.isArray(raw)) return null;
  const [pinyin = '', level = 0, gloss = '', count = 0, parts = [], radical = ''] = raw;
  return {
    pinyin,
    level,
    gloss,
    count,
    radical: unpackStrokes(radical), // the radical's strokes; [] = draw the whole character black
    parts: parts.map(([part, strokes, role = '', pos = '']) => ({ part, key: familyKey(part, pos), strokes: unpackStrokes(strokes), role, pos })),
  };
}

// The characters built on each family key: Map key -> [child, ...]. chars: Map char -> record.
export function childrenIndex(chars) {
  const index = new Map();
  for (const [ch, rec] of chars) {
    for (const p of rec.parts) {
      if (p.key === ch) continue;
      if (!index.has(p.key)) index.set(p.key, []);
      const list = index.get(p.key);
      if (!list.includes(ch)) list.push(ch);
    }
  }
  return index;
}

// Simplest first: HSK 1, 2 ... 6, then the characters beyond HSK 6; fewer strokes first.
function byLevelThenStrokes(chars) {
  const rank = (ch) => {
    const r = chars.get(ch);
    return [r.level || 9, r.count, r.pinyin];
  };
  return (a, b) => {
    const [la, ca, pa] = rank(a);
    const [lb, cb, pb] = rank(b);
    return la - lb || ca - cb || pa.localeCompare(pb);
  };
}

// One child in a family tree: how it inherits its parent.
function childNode(chars, parentKey, parentPinyin, ch) {
  const rec = chars.get(ch);
  const link = rec.parts.find((p) => p.key === parentKey) || { strokes: [], role: '' };
  const sound = link.role === 's' || link.role === 'b';
  const blue = sound && !!parentPinyin && sameRhyme(parentPinyin, rec.pinyin);
  return {
    char: ch,
    pinyin: rec.pinyin,
    level: rec.level,
    gloss: rec.gloss,
    count: rec.count,
    inherited: link.strokes,
    role: link.role,
    blue, // the owner's rule: blue pinyin
    soundChanged: sound && !blue, // a sound part whose rhyme has changed: 白 bái → 怕 pà
    children: [],
  };
}

// The family of `key`: its HSK 1-6 children, each with its own HSK 1-6 children (chains such as
// 元 → 完 → 院, at most `depth` steps from the root), and the common characters beyond HSK 6
// that are built on the root itself (`beyond`). A character is shown once per tree.
export function familyTree(chars, index, key, { depth = 3 } = {}) {
  const rootRec = chars.get(key);
  const rootPinyin = rootRec ? rootRec.pinyin : '';
  const seen = new Set([key]);
  const sort = byLevelThenStrokes(chars);
  const grow = (parentKey, parentPinyin, level) => {
    if (level > depth) return [];
    const kids = (index.get(parentKey) || []).filter((ch) => chars.get(ch)?.level && !seen.has(ch)).sort(sort);
    kids.forEach((ch) => seen.add(ch));
    return kids.map((ch) => {
      const node = childNode(chars, parentKey, parentPinyin, ch);
      node.children = grow(ch, node.pinyin, level + 1);
      return node;
    });
  };
  const children = grow(key, rootPinyin, 1);
  const beyond = (index.get(key) || [])
    .filter((ch) => !chars.get(ch).level && !seen.has(ch))
    .sort(sort)
    .map((ch) => childNode(chars, key, rootPinyin, ch));
  return { key, children, beyond };
}

// How many HSK 1-6 characters are built directly on `key`.
export function hskChildCount(chars, index, key) {
  return (index.get(key) || []).filter((ch) => chars.get(ch)?.level).length;
}

/* ---------- finding a family ---------- */

const letters = (s) => fold(s).replace(/[^a-z0-9]/g, '');

// Family keys that match the search text, best first. Chinese text: the families of its first
// character (the character itself when it has a family, then its parts). Other text: side forms
// by their Chinese name (in pinyin), English or Vietnamese name, or Kangxi number; characters by
// pinyin (with or without tones) or by a word of their meaning (3 letters or more).
// radicals: rows of the side-part table ({ key, zhPinyin, english, vietnamese, kangxi }).
export function searchFamilies({ chars, index, radicals }, query, { hasFamily = (k) => hskChildCount(chars, index, k) > 0 } = {}) {
  const q = String(query ?? '').trim();
  if (!q) return [];
  const han = [...q].find((c) => /\p{Script=Han}/u.test(c));
  if (han) {
    const out = [];
    const add = (k) => {
      if (!out.includes(k) && hasFamily(k)) out.push(k);
    };
    add(han);
    for (const r of radicals) if (r.form === han || r.key === han) add(r.key);
    for (const p of chars.get(han)?.parts || []) add(p.key);
    return out;
  }
  const word = fold(q);
  const flat = letters(q);
  if (!flat) return [];
  const gloss3 = word.replace(/[^a-z ]/g, '').trim(); // a word of a meaning: letters only
  const inGloss = gloss3.length >= 3 ? new RegExp(`(^|[^a-z])${gloss3}`) : null;
  const scored = [];
  for (const r of radicals) {
    const names = [letters(r.zhPinyin), fold(r.english), fold(r.vietnamese)];
    let score = 0;
    if (r.kangxi === flat) score = 3;
    else if (names[0] === flat || names[1] === word || names[2] === word) score = 3;
    else if (names[0].startsWith(flat) || names[1].startsWith(word) || names[2].includes(word)) score = 2;
    else if (word.length >= 3 && names[1].includes(word)) score = 1;
    if (score) scored.push([r.key, score, 0]);
  }
  for (const [ch, rec] of chars) {
    if (!hasFamily(ch)) continue;
    const py = pinyinLetters(rec.pinyin);
    const gloss = fold(rec.gloss);
    let score = 0;
    if (py === flat) score = 3;
    else if (flat.length >= 2 && py.startsWith(flat)) score = 2;
    else if (inGloss && inGloss.test(gloss)) score = 1;
    if (score) scored.push([ch, score, rec.count]);
  }
  scored.sort((a, b) => b[1] - a[1] || a[2] - b[2]);
  return [...new Set(scored.map((s) => s[0]))];
}
