// One family (字族), pushed from the Families tab: see ui/family.js. A tap on a character opens
// its word page (a sheet). params: { key } = a character, a side form, or 阝L / 阝R.
import { screen } from '../ui/components.js';
import { familyView, familyTitle, entryForChar } from '../ui/family.js';
import { showWord } from '../ui/word.js';
import { partsData } from '../data/parts.js';

async function openChar(char) {
  const { entry, entries } = await entryForChar(char);
  showWord(entry, { entries });
}

export default async function create({ key = '' } = {}, ctx = {}) {
  const data = await partsData();
  const title = familyTitle(data, key);
  const view = await familyView(key, { onOpenChar: openChar });
  const s = screen({ title, back: { label: ctx.backLabel || 'Families' }, body: [view.el], className: 'family-screen' });
  let started = false;
  return {
    el: s.el,
    title,
    onShow: () => {
      if (started) return;
      started = true;
      view.start();
    },
    onHide: () => view.stop(),
    onDestroy: () => view.destroy(),
  };
}
