// Picture → characters (picture packs): the picture is shown and the learner taps its word among
// four tiles of the list, the confusable ones first (熊猫, 小熊猫, 浣熊). The pinyin and the
// Vietnamese appear after the answer, in the footer. A tap on a tile answers the card.
import { h } from '../../ui/dom.js';
import { pictureEl } from '../../ui/picture.js';
import { chineseChars } from '../../core/extract.js';
import { pinyinLabel } from '../../core/lists.js';

function tileSize(words) {
  const longest = Math.max(...words.map((w) => [...w].length), 1);
  return longest <= 2 ? '' : longest <= 4 ? 'long' : 'sentence';
}

export function render(card, ctx) {
  const { item, list } = ctx;
  const byId = new Map((list.entries || []).map((e) => [e.id, e]));
  let options = (card.options || []).map((id) => byId.get(id)).filter(Boolean);
  if (!options.some((o) => o.id === item.id)) options = [item, ...options];
  let result = null;

  const size = tileSize(options.map((o) => o.word));
  const tiles = options.map((opt) =>
    h('button', { type: 'button', class: ['ch-tile', 'pq-tile', 'kai', size], lang: 'zh', dataset: { id: opt.id }, onClick: () => pick(opt) }, opt.word),
  );
  const el = h(
    'div',
    { class: 'pq', dataset: { item: item.id } }, // the item: for the browser test, not visible
    h('div', { class: 'rc-front-label' }, 'Which word is it?'),
    h('div', { class: 'pq-stage' }, pictureEl(item, { size: 'hero', className: 'pc-pop' })),
    h('div', { class: 'ch-tiles pq-tiles' }, tiles),
  );

  function pick(opt) {
    if (result) return;
    const correct = opt.id === item.id;
    for (const t of tiles) {
      t.disabled = true;
      if (t.dataset.id === item.id) t.classList.add('right');
      else if (t.dataset.id === opt.id) t.classList.add('wrong');
    }
    if (ctx.settings.autoSpeak) ctx.speak(chineseChars(item.word) || item.word); // inside the tap
    result = { correct, feedback: { title: correct ? undefined : 'Not quite', detail: [item.word, pinyinLabel(item), item.meaning].filter(Boolean).join(' · ') } };
    ctx.setReady(true);
    ctx.submit();
  }

  return {
    el,
    primaryLabel: 'Pick one',
    readyInitially: false,
    check() {
      return result;
    },
  };
}
