// Passages tab: every saved passage (most recently changed first). A passage is a Chinese text
// in Hanzi Grid's passage format (a title and paragraphs, from Hanzi Grid's passage prompts),
// shown on 稿纸 like Hanzi Grid's PDF (screens/passage.js).
import { screen, section, row, emptyState } from '../ui/components.js';
import { push } from '../ui/router.js';
import * as store from '../data/store.js';
import { readPassage, countsLabel } from '../core/gaozhi.js';
import { viewOf } from '../core/wordcards.js';
import { debounce } from '../core/util.js';

const openImport = () => push('passage-import', {}, { modal: true });

export default async function create() {
  const group = section({ className: 'ps-list', children: [] });
  const host = group.querySelector('.group');
  const empty = emptyState({
    icon: 'quote',
    title: 'No passages yet',
    message: 'Paste a passage in Hanzi Grid’s passage format (the reply to its passage prompts), any Chinese text, or a word list.',
    action: { label: 'Add a passage', icon: 'plus', onTap: openImport },
  });

  const s = screen({
    title: 'Passages',
    subtitle: '短文 · whole texts on 稿纸, as on Hanzi Grid’s PDF',
    tab: 'passages',
    className: 'passages-screen',
    actions: [{ icon: 'plus', ariaLabel: 'Add a passage', onTap: openImport }],
    body: [group, empty],
  });

  let destroyed = false;
  let visible = true;
  let dirty = false;

  async function load() {
    const passages = await store.getPassages();
    if (destroyed) return;
    dirty = false;
    host.replaceChildren(
      ...passages.map((p) => {
        const read = readPassage(p.rawText, p.name);
        // A word list (shown as word cards) has its own icon.
        const cards = viewOf(p.kind, read) === 'cards';
        return row({
          icon: cards ? 'listBullet' : 'quote',
          iconBg: cards ? 'var(--orange)' : 'var(--red)',
          title: p.name || 'Untitled',
          subtitle: countsLabel(read),
          className: 'ps-row',
          onTap: () => push('passage', { passageId: p.id }),
        });
      }),
    );
    group.hidden = passages.length === 0;
    empty.hidden = passages.length > 0;
  }

  const scheduleLoad = debounce(() => {
    if (destroyed) return;
    if (visible) load();
    else dirty = true;
  }, 120);
  const unsubscribe = store.onChange(({ store: name }) => {
    if (name === 'passages' || name === 'all') scheduleLoad();
  });

  try {
    await load();
  } catch (err) {
    console.error(err);
  }

  return {
    el: s.el,
    title: 'Passages',
    onShow(opts = {}) {
      visible = true;
      if (!opts.first && dirty) load();
    },
    onHide() {
      visible = false;
    },
    onDestroy() {
      destroyed = true;
      unsubscribe();
    },
  };
}
