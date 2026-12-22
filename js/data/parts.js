// Loads the Families data (data/parts/parts.json, built by tools/make-parts.mjs) once: every
// common character's reading, HSK level, short meaning, stroke count and parts, the side-part
// table and the owner's ten family maps. See js/core/parts.js for what it means.
import { charRecord, childrenIndex, hskChildCount } from '../core/parts.js';

let promise = null;

const EMPTY = { chars: new Map(), index: new Map(), radicals: [], byKey: new Map(), maps: [], checked: {} };

export function partsData() {
  if (!promise) {
    promise = fetch('data/parts/parts.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((raw) => {
        if (!raw) return EMPTY;
        const chars = new Map(Object.entries(raw.chars).map(([ch, r]) => [ch, charRecord(r)]));
        const radicals = raw.radicals.map(([group, form, key, zh, zhPinyin, english, kangxi, vietnamese]) => ({ group, form, key, zh, zhPinyin, english, kangxi, vietnamese }));
        return {
          chars,
          index: childrenIndex(chars),
          radicals,
          byKey: new Map(radicals.map((r) => [r.key, r])),
          maps: [...raw.maps],
          checked: raw.checked,
        };
      })
      .catch((err) => {
        console.warn('Families data not available', err);
        promise = null;
        return EMPTY;
      });
  }
  return promise;
}

// A family worth opening: a side part of the table, or a character with HSK 1-6 children.
export function hasFamily(data, key) {
  return data.byKey.has(key) || hskChildCount(data.chars, data.index, key) > 0;
}

// The strokes of `ch` drawn black by the stroke player on the word page and the Passages pop-up:
// its radical (部首); the rest is orange. Every stroke when the character is its own radical,
// has no radical marked, or is not in the data (a side form): then it is all black.
export async function radicalStrokes(ch, count) {
  const data = await partsData();
  const radical = data.chars.get(ch)?.radical || [];
  const all = Array.from({ length: count }, (_, i) => i);
  return radical.length && radical.length < count && radical.every((i) => i < count) ? radical : all;
}
