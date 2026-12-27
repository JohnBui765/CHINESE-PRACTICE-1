// pos.js: parts of speech (词性 cíxìng) in Hanzi Drill. Asked for on 2026-12-27.
//
// The 16 parts of speech and their Chinese terms come from Hanzi Grid's table
// (js/core/grid/parts-of-speech.js, copied unchanged). This file adds what Hanzi Drill needs on
// top of it:
//   - up to three parts of speech per word (在: v./prep./adv.), not two;
//   - the separable-verb mark (离合词 líhécí: 睡觉, 起床, 开车), written "v. sep.";
//   - more ways an AI or a dictionary writes them (疑问代词, 方位名词, a., ad., trợ động từ …),
//     so they are never taken for a meaning;
//   - the label "能愿动词 néngyuàn dòngcí modal v." (Hanzi Grid prints "mod.", which reads like
//     "modifier"; "mod." is still read).
// An entry keeps `partOfSpeech` ("n.", "v./prep./adv.", "-" = none, "" = not known) and
// `separable` (true for a separable verb). No browser APIs, so Node tests import it.
import { PARTS_OF_SPEECH, readPartOfSpeech as readOne } from './grid/parts-of-speech.js';

export { PARTS_OF_SPEECH };
export const MOST_POS = 3;
export const NO_POS = '-';

// Where the app's label differs from the abbreviation it keeps.
const SHOWN = { 'mod.': 'modal v.' };
export const shownAbbr = (abbr) => SHOWN[abbr] || abbr;

// Forms Hanzi Grid's table does not know (lower case, no spaces, no last dot).
const EXTRA = new Map(Object.entries({
  疑问代词: 'pron.', 人称代词: 'pron.', 指示代词: 'pron.', 代名词: 'pron.',
  方位名词: 'n.', 时间词: 'n.', 时间名词: 'n.', 处所词: 'n.', 方位: 'n.',
  名量词: 'm.', 动量词: 'm.', 时量词: 'm.', 借用量词: 'm.',
  趋向动词: 'v.', 判断动词: 'v.', 及物动词: 'v.', 不及物动词: 'v.',
  程度副词: 'adv.', 否定副词: 'adv.', 时间副词: 'adv.', 范围副词: 'adv.', 频率副词: 'adv.', 关联副词: 'adv.',
  动态助词: 'part.', 语气助词: 'part.', 结构助词: 'part.',
  a: 'adj.', ad: 'adv.', adjective: 'adj.', adverb: 'adv.', q: 'm.', quantifier: 'm.',
  loc: 'n.', localizer: 'n.', locative: 'n.', timeword: 'n.', 'propernoun': 'n.', pronoun: 'pron.',
  modalverb: 'mod.', 'modalv': 'mod.', 'aux.verb': 'mod.',
  'trợđộngtừ': 'mod.', 'sốlượngtừ': 'num.-m.', 'danhtừriêng': 'n.', 'phươngvịtừ': 'n.',
  'danhtừphươngvị': 'n.', 'ngữkhítừ': 'part.', 'trợtừngữkhí': 'part.', 'đạitừnghivấn': 'pron.',
}));

// The separable-verb mark, in its forms: "sep.", "(sep.)", "separable", "离合", "离合词", "VO",
// "v.-o.", "động từ li hợp".
const SEPARABLE = /(\(\s*)?(\bsep\b\.?|\bseparable\b|离合词?|\bv\.?\s*-?\s*o\b\.?|động\s+từ\s+l[iy]\s+hợp|\bl[iy]\s+hợp\b)(\s*\))?/giu;
const SPLIT = /[/,、;，；&]/;

const key = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[()（）〈〉<>[\]【】]/g, '').replace(/\s+/g, '').replace(/\.$/, '');

function readItem(item) {
  const one = readOne(item);
  if (one) return one; // one abbreviation, or "-" for none
  return EXTRA.get(key(item)) || null;
}

// Reads the text of a part-of-speech column. Returns null when the text is not a part of speech
// (then the column is something else, the meaning), else { value, separable, dropped }:
// value "n." / "v./prep./adv." / "-" / ""; dropped = how many past MOST_POS were left out.
export function readPos(text) {
  let s = String(text ?? '').normalize('NFKC').trim();
  if (s === '') return { value: '', separable: false, dropped: 0 };
  let separable = false;
  const without = s.replace(SEPARABLE, () => { separable = true; return ' '; }).replace(/\s+/g, ' ').trim();
  if (separable) s = without.replace(/^[/,、;，；&.\s]+|[/,、;，；&\s]+$/g, '');
  if (separable && s === '') return { value: 'v.', separable: true, dropped: 0 };
  const found = [];
  for (const raw of s.split(SPLIT)) {
    const item = raw.trim();
    if (!item) continue;
    const abbr = readItem(item);
    if (abbr === null) return null;
    if (abbr === NO_POS) {
      if (found.length) return null;
      continue;
    }
    if (!found.includes(abbr)) found.push(abbr);
  }
  if (!found.length) return separable ? { value: 'v.', separable, dropped: 0 } : { value: NO_POS, separable: false, dropped: 0 };
  // A separable verb is a verb: "sep." on "n." alone means the noun is also a separable verb.
  if (separable && !found.includes('v.')) found.push('v.');
  return { value: found.slice(0, MOST_POS).join('/'), separable, dropped: Math.max(0, found.length - MOST_POS) };
}

// How the app writes a part of speech in a saved list: "v./n. sep.", "n.", "-".
export function posText(value, separable = false) {
  if (!value) return '';
  return value + (separable && value !== NO_POS ? ' sep.' : '');
}

// True when the text is exactly how the app writes one: such a text is never a meaning, so it is
// read as the part of speech even as the last column ("国 | guó | n.").
export function isPosText(text) {
  const s = String(text ?? '').trim();
  const r = s ? readPos(s) : null;
  return !!r && posText(r.value, r.separable) === s;
}

const BY_ABBR = new Map(PARTS_OF_SPEECH.map((p) => [p.abbr, p]));

// The table rows of "v./prep." (unknown ones left out).
export function posRows(value) {
  return String(value ?? '').split('/').map((a) => a.trim()).filter(Boolean).map((a) => BY_ABBR.get(a)).filter(Boolean);
}

// "动词 dòngcí v. / 介词 jiècí prep. · 离合 líhé"; '' for "-" and "".
export function posLabel(value, separable = false) {
  const rows = posRows(value);
  if (!rows.length) return '';
  const label = rows.map((p) => `${p.zh} ${p.pinyin} ${shownAbbr(p.abbr)}`).join(' / ');
  return separable ? `${label} · 离合 líhé` : label;
}

// The short form on a passage tag: the Chinese term of the first part of speech ("名词"), or
// null when there is none.
export function posTerm(value) {
  const first = posRows(value)[0];
  return first ? first.zh : null;
}

// The words to say aloud for a tag: every Chinese term, then 离合词 for a separable verb.
export function posSpeech(value, separable = false) {
  const terms = posRows(value).map((p) => p.zh);
  if (separable) terms.push('离合词');
  return terms.join('，');
}

// One colour group per part of speech (CSS class pos-<group>).
const GROUP = { 'n.': 'n', 'v.': 'v', 'mod.': 'v', 'adj.': 'adj', 'adv.': 'adv', 'pron.': 'pron' };
export const posGroup = (value) => GROUP[posRows(value)[0]?.abbr] || 'other';
