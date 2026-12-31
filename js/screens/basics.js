// Basics (入门 rùmén): the list of the seven lessons on how characters work, pushed from the
// Families tab or the Today card. A row shows the lesson's title and Chinese term, a tick once
// its quiz was passed, the best score, and "Start" on the next lesson. A tap opens the lesson
// (screens/basics-lesson.js).
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { screen, section } from '../ui/components.js';
import { push } from '../ui/router.js';
import * as store from '../data/store.js';
import { basicsLessons } from '../ui/basics.js';
import { cleanProgress, nextLesson } from '../core/basics.js';

export default async function create(params, ctx = {}) {
  const data = await basicsLessons();
  const host = h('div', { class: 'bs-list' });

  function render() {
    const progress = cleanProgress(store.settings().basics);
    const next = nextLesson(data.lessons, progress);
    const rows = data.lessons.map((lesson, k) => {
      const done = progress.done.includes(lesson.id);
      const best = progress.best[lesson.id];
      const mark = done
        ? h('span', { class: 'bs-mark done', 'aria-label': 'Passed' }, icon('check', { size: 16 }))
        : h('span', { class: ['bs-mark', next === lesson && 'next'] }, String(k + 1));
      const right = next === lesson ? h('span', { class: 'bs-start' }, 'Start') : best ? h('span', { class: ['bs-best', done && 'done'] }, `${best.right}/${best.total}`) : null;
      return h(
        'button',
        { type: 'button', class: 'bs-row', onClick: () => push('basics-lesson', { id: lesson.id }) },
        mark,
        h('span', { class: 'bs-row-text' }, h('span', { class: 'bs-row-title' }, lesson.title), h('span', { class: 'bs-row-sub' }, h('span', { class: 'kai', lang: 'zh' }, lesson.zh), ` ${lesson.py} · ${lesson.blurb}`)),
        right,
        icon('chevronRight', { size: 16 }),
      );
    });
    const doneCount = progress.done.length;
    host.replaceChildren(
      section({
        header: doneCount ? `${doneCount} of ${data.lessons.length} passed` : `${data.lessons.length} lessons`,
        footer: `Each lesson ends with a quiz of ten questions made from HSK words. ${Math.round((data.pass || 0.7) * 10)} right passes it.`,
        children: rows,
        className: 'bs-section',
      }),
    );
  }
  render();
  const off = store.onChange((d) => {
    if (d.store === 'all' || (d.store === 'settings' && d.key === 'basics')) render();
  });

  const s = screen({
    title: 'Basics',
    subtitle: '入门 rùmén · how Chinese characters work',
    back: { label: ctx.backLabel || 'Back' },
    body: [host],
    className: 'basics-screen',
  });
  return { el: s.el, title: 'Basics', onDestroy: off };
}
