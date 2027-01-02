// Hear it, tap the picture (picture packs): the phone says the word (no characters, no pinyin
// on screen) and the learner taps its picture among up to four. The word is said when the card
// comes up only after a tap (iOS allows speech inside a tap only), so the big play button is the
// first thing to press; it can be pressed again at any time. A tap on a picture answers the card.
import { h } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { pictureEl } from '../../ui/picture.js';
import { chineseChars } from '../../core/extract.js';
import { pinyinLabel } from '../../core/lists.js';

export function render(card, ctx) {
  const { item, list } = ctx;
  const byId = new Map((list.entries || []).map((e) => [e.id, e]));
  let options = (card.options || []).map((id) => byId.get(id)).filter(Boolean);
  if (!options.some((o) => o.id === item.id)) options = [item, ...options];
  const say = (e) => chineseChars(e.word) || e.word;
  let result = null;
  let heard = false;

  const play = h(
    'button',
    { type: 'button', class: 'ls-play', 'aria-label': 'Hear the word', onClick: () => hear() },
    h('span', { class: 'ls-play-ring' }),
    icon('play', { size: 34 }),
  );
  const playHint = h('div', { class: 'ls-hint' }, 'Tap to hear the word');

  const tiles = options.map((opt) =>
    h(
      'button',
      { type: 'button', class: 'ls-tile', dataset: { id: opt.id }, 'aria-label': `Picture ${options.indexOf(opt) + 1}`, onClick: () => pick(opt) },
      pictureEl(opt, { size: 'tile' }),
      h('span', { class: 'ls-tile-word kai', lang: 'zh' }, opt.word),
    ),
  );

  const el = h(
    'div',
    { class: 'ls', dataset: { item: item.id } }, // the item: for the browser test, not visible
    h('div', { class: 'rc-front-label' }, 'Hear it, tap the picture'),
    h('div', { class: 'ls-top' }, play, playHint),
    h('div', { class: ['ls-grid', tiles.length <= 2 && 'two'] }, tiles),
  );

  function hear() {
    ctx.speak(say(item));
    if (!heard) {
      heard = true;
      playHint.textContent = 'Tap to hear it again';
    }
    play.classList.remove('pulse');
    void play.offsetWidth;
    play.classList.add('pulse');
  }

  function pick(opt) {
    if (result) return;
    const correct = opt.id === item.id;
    for (const t of tiles) {
      t.disabled = true;
      if (t.dataset.id === item.id) t.classList.add('right');
      else if (t.dataset.id === opt.id) t.classList.add('wrong');
      else t.classList.add('faded');
    }
    el.classList.add('answered');
    ctx.speak(say(item)); // inside the tap
    result = { correct, feedback: { title: correct ? undefined : 'Not quite', detail: [item.word, pinyinLabel(item), item.meaning].filter(Boolean).join(' · ') } };
    ctx.setReady(true);
    ctx.submit();
  }

  return {
    el,
    primaryLabel: 'Tap a picture',
    readyInitially: false,
    check() {
      return result;
    },
  };
}
