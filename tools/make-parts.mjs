// Builds data/parts/parts.json, the data of the Families tab: for each of the 3,500 common
// characters (and the two HSK characters outside them, 嗯 粽), its reading, HSK level, a short meaning, its stroke count and its direct parts
// (which strokes each part owns, and whether the part gives the meaning or the sound) and the
// strokes of its radical (部首).
// Sources, each pinned to one commit and checked against its SHA-256 (both LGPL-3.0):
//   animCJK dictionaryZhHans.txt: the parts and their strokes ("acjk"), Unihan readings and
//     meanings for the characters beyond HSK 6 (the same project and commit as the stroke data);
//   Make Me a Hanzi dictionary.txt: the etymology (which part gives the meaning, which the sound).
// The HSK level of a character = the lowest level of an HSK word that contains it (data/hsk/).
// Usage: node tools/make-parts.mjs   (downloads the sources once into tools/cache/)
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAcjk, packStrokes } from '../js/core/parts.js';
import { readHsk } from '../js/core/hsk.js';
import { splitPinyin } from '../js/core/pinyin.js';
import { chineseChars } from '../js/core/extract.js';
import { pinyinLetters } from '../js/core/lists.js';

const ANIMCJK = 'c63765b150cbd567c71d05cf4a4f8d00b57045c9';
const MMAH = 'bddc96d41bef78427ed0e034e9f7e31d71fd1b92';
const SOURCES = {
  animcjk: {
    url: `https://raw.githubusercontent.com/parsimonhi/animCJK/${ANIMCJK}/dictionaryZhHans.txt`,
    sha256: '045076a0c94b593aabbe70c23015cb3959e959fe8cc2765845e774137c0db993',
    cache: `dictionaryZhHans-${ANIMCJK.slice(0, 7)}.txt`,
  },
  mmah: {
    url: `https://raw.githubusercontent.com/skishore/makemeahanzi/${MMAH}/dictionary.txt`,
    sha256: '744bb05d5b0742e9ee35c37791f94d56a173349b3367569e7ca11e510364d203',
    cache: `makemeahanzi-dictionary-${MMAH.slice(0, 7)}.txt`,
  },
};

// The owner's ten family maps (HSK1-3_character_families.pdf): checked by the owner, so these
// links are always kept. Root first, then its children; the second-level chains follow.
const MAPS = '子见白可元门青交马木';
const CHECKED = {
  子: '字好学孩', 见: '现视觉', 白: '百的怕拍', 可: '哥阿河', 哥: '歌', 阿: '啊', 元: '完玩远园', 完: '院',
  门: '间们问闻', 间: '简', 青: '请情晴睛清静', 交: '校饺较', 马: '妈吗码骑', 木: '本休机杯', 本: '体',
};
// Where the etymology data says nothing useful about a link the owner's map shows.
// child + part -> role (s = the part gives the sound, m = the meaning, b = both).
const ROLE_FIXES = { 哥可: 's' };

// The same part written in different ways in the two sources (side form, full form, old form).
const FORMS = [
  '𥫗⺮竹', '𧾷⻊足', '月⺼肉', '礻示', '衤衣', '讠言', '钅金', '饣食', '纟糸', '犭犬', '刂刀', '忄心', '扌手', '氵水',
  '亻人', '艹⺾艸', '辶辵', '阝阜邑', '王玉', '灬火', '攵攴', '⺈𠂊',
].map((g) => [...g]);
const sameForm = (a, b) => !!a && !!b && (a === b || FORMS.some((g) => g.includes(a) && g.includes(b)));
const formsOf = (part) => FORMS.find((g) => g.includes(part)) || [part];

// The parts at the top of an ideographic description (Make Me a Hanzi's "decomposition"):
// ⿰亻本 → 亻, 本; ⿰⿸尸巾刂 → (a group), 刂. Groups are left out.
const IDS_ARITY = { '⿰': 2, '⿱': 2, '⿲': 3, '⿳': 3, '⿴': 2, '⿵': 2, '⿶': 2, '⿷': 2, '⿸': 2, '⿹': 2, '⿺': 2, '⿻': 2 };
function topParts(ids) {
  const t = [...String(ids ?? '')];
  if (!IDS_ARITY[t[0]]) return [];
  let i = 1;
  const skip = () => {
    if (IDS_ARITY[t[i]]) {
      const n = IDS_ARITY[t[i++]];
      for (let k = 0; k < n && i < t.length; k++) skip();
    } else i++;
  };
  const out = [];
  for (let k = 0; k < IDS_ARITY[t[0]] && i < t.length; k++) {
    if (!IDS_ARITY[t[i]]) out.push(t[i]);
    skip();
  }
  return out;
}

const root = fileURLToPath(new URL('..', import.meta.url));

async function source({ url, sha256, cache }) {
  const file = join(root, 'tools', 'cache', cache);
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    console.log('downloading', url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`download failed: ${res.status} ${url}`);
    text = await res.text();
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text);
  }
  const sha = createHash('sha256').update(text).digest('hex');
  if (sha !== sha256) throw new Error(`${cache} does not match the pinned commit (sha256 ${sha})`);
  const map = new Map();
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const d = JSON.parse(line);
    map.set(d.character, d);
  }
  return map;
}

const TONED = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/;

// "to love; to like; to be fond of" -> "to love; to like"; Unihan's "ask, request; invite" too.
function shortGloss(text) {
  let s = String(text ?? '')
    .split(';')
    .slice(0, 2)
    .map((x) => x.trim())
    .filter(Boolean)
    .join('; ');
  if (s.length > 34) s = s.split(';')[0];
  if (s.length > 34) s = s.slice(0, s.lastIndexOf(',', 34) > 0 ? s.lastIndexOf(',', 34) : s.lastIndexOf(' ', 34) > 0 ? s.lastIndexOf(' ', 34) : 34);
  s = s.trim();
  // A cut inside brackets: close them ("(measure word for people)", not "(measure word for peop").
  if ((s.match(/\(/g) || []).length > (s.match(/\)/g) || []).length) {
    const open = s.lastIndexOf('(');
    // Words before the brackets: keep them alone ("sticky rice dumpling"); else close the
    // brackets after the last whole word that is not a joining word.
    s = open > 0 ? s.slice(0, open).trim() : `${s.replace(/(\s+(and|or|for|of|the|a|an|to|in|with|shows?))+\s*$/i, '').replace(/[\s(,:]+$/, '')})`;
  }
  return s;
}

// Which part of a character a link is, from Make Me a Hanzi: the sound (s), the meaning (m),
// both (b), or '' = not known but a real part of the modern character (a part at the top of its
// decomposition: 又 in 汉, a simplified form), or x = the part only looks like it is there (in a
// picture such as 米, or a piece that is neither): such links are left out.
function roleOf(d, child, part) {
  const fix = ROLE_FIXES[child + part];
  if (fix) return fix;
  const e = d?.etymology;
  const top = topParts(d?.decomposition).some((p) => sameForm(p, part));
  const sound = (hint) => formsOf(part).some((f) => new RegExp(`${f} (also )?provides? the pronunciation`).test(hint || ''));
  if (!e) return !d || !d.decomposition || /？/.test(d.decomposition) || top ? '' : 'x';
  if (e.type === 'pictophonetic') {
    const s = sameForm(e.phonetic, part);
    const m = sameForm(e.semantic, part);
    if (s || m) return s && m ? 'b' : s ? 's' : 'm';
    return top ? '' : 'x';
  }
  if (e.type === 'ideographic') {
    if (sound(e.hint)) return 'b';
    if (formsOf(part).some((f) => (e.hint || '').includes(f))) return 'm';
    return top ? '' : 'x';
  }
  // A picture (pictographic): its pieces are not parts, unless one gives the sound (小 in 少).
  return sound(e.hint) ? 'b' : 'x';
}

const anim = await source(SOURCES.animcjk);
const mmah = await source(SOURCES.mmah);
const common = (await readFile(join(root, 'data', 'common3500.txt'), 'utf8')).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
// Plus the characters of HSK 1-6 words that are not among the 3,500 (嗯 粽): they have stroke data.
const extra = (await readFile(join(root, 'data', 'stroke-chars.txt'), 'utf8')).split(/\r?\n/).map((l) => l.trim()).filter((c) => c && !common.includes(c));
common.push(...extra);
const counts = new Map();
for (const f of await readdir(join(root, 'data', 'strokes'))) {
  if (!/^[0-9a-f]+\.json$/.test(f)) continue;
  for (const [ch, d] of Object.entries(JSON.parse(await readFile(join(root, 'data', 'strokes', f), 'utf8')))) counts.set(ch, d.s.length);
}
const hsk = [];
for (const n of [1, 2, 3, 4, 5, 6]) hsk.push(...readHsk(await readFile(join(root, 'data', 'hsk', `hsk${n}.txt`), 'utf8'), n));
const radicals = (await readFile(join(root, 'data', 'parts', 'radicals.txt'), 'utf8'))
  .split(/\r?\n/)
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => l.split('|').map((c) => c.trim()));

// The reading, level and short meaning of a character.
function about(ch) {
  const words = hsk.filter((e) => chineseChars(e.word).includes(ch));
  const readings = (anim.get(ch)?.pinyin || mmah.get(ch)?.pinyin || []).map((p) => p.toLowerCase());
  if (!words.length) return { pinyin: readings[0] || '', level: 0, gloss: shortGloss(anim.get(ch)?.definition || mmah.get(ch)?.definition) };
  const level = Math.min(...words.map((e) => e.hsk));
  const single = words.find((e) => chineseChars(e.word) === ch);
  if (single) return { pinyin: single.pinyin.toLowerCase(), level, gloss: shortGloss(single.meaning) };
  const w = words[0];
  const chars = [...chineseChars(w.word)];
  const syllable = (splitPinyin(w.pinyin, chars.join('')) || [])[chars.indexOf(ch)]?.toLowerCase() || '';
  // A neutral tone in the word (眼睛 yǎnjing): the character's own reading with the same letters.
  const pinyin = TONED.test(syllable) ? syllable : readings.find((r) => pinyinLetters(r) === pinyinLetters(syllable)) || syllable || readings[0] || '';
  return { pinyin, level, gloss: `${shortGloss(w.meaning)} (${w.word})` };
}

const chars = {};
const unread = [];
const stats = { links: 0, dropped: 0, kept: { m: 0, s: 0, b: 0, '': 0 } };
const droppedHsk = [];
for (const ch of common) {
  const parsed = parseAcjk(anim.get(ch)?.acjk);
  const count = counts.get(ch) || 0;
  const info = about(ch);
  let parts = [];
  if (!parsed || parsed.total !== count) unread.push(ch);
  else {
    for (const p of parsed.parts) {
      if (p.strokes.length < 2 || p.part === ch) continue; // single strokes are not families
      stats.links++;
      let role = roleOf(mmah.get(ch), ch, p.part);
      if (role === 'x' && (CHECKED[p.part] || '').includes(ch)) role = '';
      if (role === 'x') {
        stats.dropped++;
        if (info.level) droppedHsk.push(`${p.part}→${ch}`);
        continue;
      }
      stats.kept[role]++;
      parts.push([p.part, packStrokes(p.strokes), role, p.pos]);
    }
  }
  chars[ch] = [info.pinyin, info.level, info.gloss, count, parts];
  // The radical's strokes (the word page draws them black, the rest orange); left out when the
  // whole character is its radical or none is marked.
  const radical = parsed && parsed.total === count ? parsed.radical : [];
  if (radical.length && radical.length < count) {
    chars[ch].push(packStrokes(radical));
    stats.radicals = (stats.radicals || 0) + 1;
  }
}

// Every checked link must be there.
for (const [parent, kids] of Object.entries(CHECKED)) {
  for (const kid of kids) {
    if (!chars[kid][4].some((p) => p[0] === parent)) throw new Error(`the owner's link ${parent} → ${kid} is missing`);
  }
}

const out = { v: 1, maps: MAPS, checked: CHECKED, radicals, chars };
const json = JSON.stringify(out);
await writeFile(join(root, 'data', 'parts', 'parts.json'), json);
console.log(`parts: ${common.length} characters, ${(Buffer.byteLength(json) / 1024).toFixed(0)} KB; links kept ${stats.links - stats.dropped} (meaning ${stats.kept.m}, sound ${stats.kept.s}, both ${stats.kept.b}, not known ${stats.kept['']}), dropped as look-alikes ${stats.dropped} (${droppedHsk.length} with an HSK 1-6 child)`);
if (unread.length) console.log(`no parts (the decomposition does not match the stroke data): ${unread.join('')}`);
if (process.argv.includes('--dropped')) console.log(droppedHsk.join(' '));
