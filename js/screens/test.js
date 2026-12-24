// One test: what it covers, its parts, how to take it (Exam or Practice), the sitting in
// progress and the past results. Opened from the Tests screen.
import { h } from '../ui/dom.js';
import { screen, section, row, emptyState, actionSheet, confirm, toast } from '../ui/components.js';
import { push, pop } from '../ui/router.js';
import * as store from '../data/store.js';
import { questions, scoreRun, formatPoints, maxPoints } from '../core/tests.js';
import { debounce, plural, formatDate } from '../core/util.js';
import { SET_LOOK } from './tests.js';

const MODE_TEXT = {
  exam: 'Like the paper test: each recording plays twice at most, and a finished part locks.',
  practice: 'Check each answer as you go. Recordings play as often as you like. Hints cost half the points.',
};

export default async function create(params) {
  const host = h('div', { class: 'test-detail' });
  const s = screen({
    title: 'Test',
    back: { label: 'Tests' },
    actions: [{ icon: 'ellipsis', ariaLabel: 'More', onTap: () => more() }],
    className: 'test-screen',
    body: [host],
  });

  let test = null;
  let destroyed = false;
  let visible = true;
  let dirty = false;

  const start = (mode) => push('test-run', { testId: test.id, mode }, { modal: true });
  const resume = (run) => push('test-run', { runId: run.id }, { modal: true });

  async function more() {
    if (!test) return;
    const choice = await actionSheet({ title: test.title || 'Test', actions: [{ label: 'Delete this test', value: 'delete', style: 'destructive' }] });
    if (choice !== 'delete') return;
    const ok = await confirm({ title: 'Delete this test?', message: 'Its results go too. You can open the test file again later.', confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    await store.deleteTest(test.id);
    toast('Test deleted');
    pop();
  }

  async function load() {
    test = await store.getTest(params.testId);
    if (destroyed) return;
    dirty = false;
    if (!test) {
      host.replaceChildren(emptyState({ icon: 'target', title: 'Test not found', message: 'It may have been deleted.' }));
      return;
    }
    const runs = await store.getRuns(test.id);
    if (destroyed) return;
    const look = SET_LOOK[test.set] || { icon: 'target', color: 'var(--gray)' };
    const qs = questions(test);
    const title = `Test ${test.set || ''} · ${test.setName || ''}`.trim();
    s.el.querySelector('.large-title').textContent = title;
    s.el.querySelector('.nav-title').textContent = title;

    const head = h(
      'div',
      { class: 'td-head' },
      h('div', { class: 'td-lesson' }, test.lesson ? `Bài ${test.lesson}` : '', test.title ? h('span', { class: 'kai', lang: 'zh' }, ` ${test.title}`) : null),
      test.pinyin || test.english ? h('div', { class: 'td-sub' }, [test.pinyin, test.english].filter(Boolean).join(' · ')) : null,
      test.focus ? h('div', { class: 'td-focus' }, test.focus) : null,
      h('div', { class: 'td-meta' }, `${plural(qs.length, 'question')} · ${formatPoints(maxPoints(test))} points`),
    );

    const open = runs.find((r) => !r.finishedAt);
    const startSection = section({
      header: 'Take the test',
      children: [
        open
          ? row({
              icon: 'play',
              iconBg: 'var(--orange)',
              title: `Resume (${open.mode === 'exam' ? 'Exam' : 'Practice'})`,
              subtitle: `Question ${(open.at || 0) + 1} of ${qs.length} · started ${formatDate(open.startedAt)}`,
              onTap: () => resume(open),
            })
          : null,
        row({ icon: 'clock', iconBg: look.color, title: 'Exam', subtitle: MODE_TEXT.exam, onTap: () => startNew('exam', open) }),
        row({ icon: 'lightbulb', iconBg: 'var(--green)', title: 'Practice', subtitle: MODE_TEXT.practice, onTap: () => startNew('practice', open) }),
      ].filter(Boolean),
    });

    const parts = section({
      header: 'Parts',
      children: (test.parts || []).map((p, i) => {
        const n = qs.filter((q) => q.partIndex === i).length;
        return row({
          title: `Part ${p.id} · ${p.name}`,
          subtitle: [p.note, `${plural(n, 'question')}, ${formatPoints(Number(p.points) || qs.filter((q) => q.partIndex === i).reduce((t, q) => t + (Number(q.points) || 0), 0))} points`].filter(Boolean).join(' · '),
          accessory: 'none',
        });
      }),
    });

    const grammar = (test.grammar || []).length
      ? section({
          header: 'Grammar points',
          children: test.grammar.map((g) =>
            row({ title: [g.name, g.zh].filter(Boolean).join(' · '), subtitle: g.text || '', accessory: 'none' }),
          ),
        })
      : null;

    const done = runs.filter((r) => r.finishedAt);
    const past = done.length
      ? section({
          header: 'Results',
          children: done.map((r) => {
            const sc = scoreRun(test, r.answers);
            const pct = sc.max ? Math.round((sc.points / sc.max) * 100) : 0;
            return row({
              icon: 'trophy',
              iconBg: pct >= 80 ? 'var(--green)' : pct >= 50 ? 'var(--orange)' : 'var(--red)',
              title: `${formatPoints(sc.points)} / ${formatPoints(sc.max)} · ${pct}%`,
              subtitle: `${r.mode === 'exam' ? 'Exam' : 'Practice'} · ${formatDate(r.finishedAt)}${sc.pending ? ` · ${plural(sc.pending, 'answer')} to mark yourself` : ''}`,
              onTap: () => push('test-results', { runId: r.id }, { modal: true }),
            });
          }),
        })
      : null;

    host.replaceChildren(head, startSection, parts, grammar || '', past || '');
  }

  async function startNew(mode, open) {
    if (open) {
      const ok = await confirm({
        title: 'Start again?',
        message: `You have a test in progress (question ${(open.at || 0) + 1}). Starting again throws it away.`,
        confirmLabel: 'Start again',
        destructive: true,
      });
      if (!ok) return;
      await store.deleteRun(open.id);
    }
    start(mode);
  }

  const scheduleLoad = debounce(() => {
    if (destroyed) return;
    if (visible) load();
    else dirty = true;
  }, 120);
  const unsubscribe = store.onChange(({ store: name }) => {
    if (name === 'tests' || name === 'testRuns' || name === 'all') scheduleLoad();
  });

  await load();

  return {
    el: s.el,
    title: 'Test',
    missing: !test,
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
