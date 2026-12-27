// The part-of-speech tag (词性): a small box with the Chinese term and the abbreviation
// ("动词 v.", "动词 v. · sep."), coloured by class. Used on the word page, the back of recall cards
// and the Passages tab. A tap says the term aloud (动词，离合词); Passages also writes its
// characters in the stroke pop-up (see screens/passage.js).
import { h } from './dom.js';
import { posRows, posLabel, posSpeech, posGroup, shownAbbr } from '../core/pos.js';

// The entry each tag stands for (Passages: a long press on a tag opens that word's page).
export const tagEntries = new WeakMap();

// entry: anything with partOfSpeech (and separable). size: 'big' (beside a word) or 'small'.
// onTap(entry, text): called with the words to say; null = no tap. button: a button even without
// onTap (Passages handles the taps on the whole page). short: the first character of the term
// only (名 for 名词), for a tag under one box. abbr: false leaves the abbreviation out. A long
// press shows the whole label (title).
export function posTag(entry, { size = 'big', onTap = null, short = false, first = false, button = !!onTap, abbr: withAbbr = !short } = {}) {
  const rows = posRows(entry?.partOfSpeech);
  if (!rows.length) return null;
  const sep = !!entry.separable;
  // first: the first term only, with a + when there are more (a tag in a narrow place).
  const zh = short ? rows[0].zh.slice(0, 1) + (rows.length > 1 ? '+' : '') : first ? rows[0].zh + (rows.length > 1 ? '+' : '') : rows.map((r) => r.zh).join(' / ');
  const abbr = rows.map((r) => shownAbbr(r.abbr)).join(' / ') + (sep ? ' · sep.' : '');
  const node = h(
    button ? 'button' : 'span',
    {
      class: ['pos-tag', `pos-${size}`, `pos-${posGroup(entry.partOfSpeech)}`],
      type: button ? 'button' : undefined,
      title: posLabel(entry.partOfSpeech, sep),
      'aria-label': `Part of speech: ${posLabel(entry.partOfSpeech, sep)}`,
      'data-pos-say': posSpeech(entry.partOfSpeech, sep),
      'data-pos-chars': rows.map((r) => r.zh).join('/'), // the terms, '/' between them (the pop-up's gaps)
      onClick: onTap ? (e) => { e.stopPropagation(); onTap(entry, posSpeech(entry.partOfSpeech, sep)); } : undefined,
    },
    h('span', { class: 'pos-zh kai', lang: 'zh' }, zh),
    withAbbr ? h('span', { class: 'pos-abbr' }, abbr) : null,
  );
  tagEntries.set(node, entry.entry || entry);
  return node;
}

// The line under the pinyin and meaning on the word page and recall cards:
// "动词 dòngcí v. · 离合 líhé" as a tag, tap to hear the term.
export function posLine(entry, say) {
  const tag = posTag(entry, { size: 'big', onTap: say ? (_e, text) => say(text) : null });
  if (!tag) return null;
  return h('div', { class: 'pos-line' }, tag, h('span', { class: 'pos-full' }, posLabel(entry.partOfSpeech, entry.separable)));
}
