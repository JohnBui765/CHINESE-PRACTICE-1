// The word-class store (asked for on 2026-12-27): every word of the owner's lists with its part
// of speech, plus the HSK dictionary's (HSK 1-3 have labels, written by AI), as one index for
// the Passages tab's tags. Built when asked, kept until a list changes.
import * as store from './store.js';
import { hskDictionary } from './hsk.js';
import { posIndex } from '../core/postags.js';

let cached = null; // { lists: entries[], hsk: entries[] }

store.onChange(({ store: name }) => {
  if (name === 'lists' || name === 'all') cached = null;
});

async function sources() {
  if (!cached) {
    const [lists, dict] = await Promise.all([store.getLists(), hskDictionary()]);
    cached = {
      lists: lists.flatMap((l) => l.entries || []), // newest list first (getLists' order)
      hsk: dict.lists.flatMap((l) => l.entries),
    };
  }
  return cached;
}

// The index for a passage: its own lines first (own: entries with partOfSpeech), then the lists,
// then the HSK dictionary.
export async function wordClassIndex(own = []) {
  const { lists, hsk } = await sources();
  return posIndex(own, lists, hsk);
}
