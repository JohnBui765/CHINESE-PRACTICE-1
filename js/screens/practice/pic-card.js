// Picture cards (picture packs), graded by the learner like the recall cards. Direction
// "picture": the front is the picture; the learner says or thinks of the word, then turns the
// card. Direction "word": the front is the characters; the learner pictures the thing. The back
// shows the picture, the characters, the pinyin and the Vietnamese (never English), a speaker
// and the word page.
import { h } from '../../ui/dom.js';
import { iconButton } from '../../ui/components.js';
import { showWord } from '../../ui/word.js';
import { pictureEl } from '../../ui/picture.js';
import { chineseChars } from '../../core/extract.js';
import { pinyinLabel } from '../../core/lists.js';
import { pinyinNode, sayButton, sizeClass, makeFlipper } from './recall.js';

export function render(card, ctx) {
  const { item, settings, list } = ctx;
  const dir = card.dir === 'word' ? 'word' : 'picture';
  const say = chineseChars(item.word) || item.word;
  let revealed = false;
  let flipped = false;

  const front =
    dir === 'picture'
      ? h(
          'div',
          { class: 'fc-face fc-front pc-front' },
          h('div', { class: 'pc-label' }, 'What is this?'),
          h('div', { class: 'pc-stage' }, pictureEl(item, { size: 'hero', className: 'pc-pop' })),
          h('div', { class: 'fc-hint' }, 'Say it in Chinese, then tap'),
        )
      : h(
          'div',
          { class: 'fc-face fc-front pc-front' },
          sayButton(say, ctx.speak, { className: 'fc-say', variant: 'filled' }),
          h('div', { class: 'pc-label' }, 'Picture it'),
          h('div', { class: 'fc-front-main' }, h('div', { class: ['rc-word', 'kai', sizeClass(item.word)], lang: 'zh' }, item.word)),
          h('div', { class: 'fc-hint' }, 'See it in your mind, then tap'),
        );

  const back = h(
    'div',
    { class: 'fc-face fc-back pc-back', 'aria-hidden': 'true' },
    h('div', { class: 'pc-back-pic' }, pictureEl(item, { size: 'card' })),
    h('div', { class: 'pc-word kai', lang: 'zh' }, item.word),
    pinyinNode(item, 'pc-pinyin'),
    item.meaning ? h('div', { class: 'pc-vi', lang: 'vi' }, item.meaning) : null,
    h(
      'div',
      { class: 'pc-actions' },
      sayButton(say, ctx.speak, { className: 'pc-say', variant: 'filled' }),
      iconButton({
        icon: 'pencil',
        label: 'How to write it',
        variant: 'filled',
        className: 'pc-strokes',
        onTap: (e) => {
          e.stopPropagation();
          showWord(item, { entries: list.entries });
        },
      }),
    ),
  );

  const cardEl = h('div', { class: 'fc-card pc-card', onClick: () => onCardTap() }, front, back);
  const el = h('div', { class: 'fc pc' }, h('div', { class: 'fc-scene' }, cardEl));
  const flipper = makeFlipper(cardEl, front, back);

  function flip(to) {
    if (to === flipped || flipper.animating()) return;
    flipped = to;
    flipper.flip(to);
  }

  function reveal() {
    if (revealed) return;
    revealed = true;
    flip(true);
    if (settings.autoSpeak && ctx.speak) ctx.speak(say); // inside the tap (iOS)
    ctx.showGradeButtons();
  }

  function onCardTap() {
    if (!revealed) ctx.submit();
    else flip(!flipped);
  }

  return {
    el,
    primaryLabel: 'Show answer',
    readyInitially: true,
    check() {
      reveal();
      return null;
    },
    grade(correct) {
      if (!flipped) flip(true);
      return { correct, feedback: { title: correct ? 'Nice!' : 'Keep practising', detail: [item.word, pinyinLabel(item), item.meaning].filter(Boolean).join(' · ') } };
    },
    destroy() {
      flipper.cancel();
    },
  };
}
