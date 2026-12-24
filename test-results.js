// The result of one sitting of a test: the score, each part, each grammar point (Set 3), the
// answers still to mark yourself, every question with its mark (a tap reviews it), and the
// characters to write again, which can become a list for the usual drills.
import { h } from '../ui/dom.js';
import { button, ring, section, row, emptyState, toast } from '../ui/components.js';
import { pop, push, replace } from '../ui/router.js';
import * as store from '../data/store.js';
import { questions, markQuestion, scoreRun, formatPoints, missedWords, missedListText } from '../core/tests.js';
import { readText } from '../core/extract.js';
import { withIds } from '../core/lists.js';
import { uid, debounce } from '../core/util.js';

const MISSED_NAME = 'Missed in tests';

function headline(pct) {
  if (pct >= 90) return { title: 'Excellent!', tone: 'var(--green)' };
  if (pct >= 75) return { title: 'Great work!', tone: 'var(--green)' };
  if (pct >= 50) return { title: 'Good effort', tone: 'var(--orange)' };
  return { title: 'Keep going', tone: 'var(--red)' };
}

const STATUS = {
  right: { icon: 'checkCircle', color: 'var(--green)', text: 'Right' },
  part: { icon: 'pencil', color: 'var(--orange)', text: 'Part of the points' },
  self: { icon: 'pencil', color: 'var(--blue)', text: 'Your own mark' },
  wrong: { icon: 'xCircle', color: 'var(--red)', text: 'Wrong' },
  empty: { icon: 'circle', color: 'var(--gray)', text: 'No answer' },
  pending: { icon: 'pencil', color: 'var(--purple)', text: 'Mark it yourself' },
};

// A short line for a question in the list: its Chinese, or its English task.
function questionText(q) {
  const p = q.prompt || {};
  const t = p.zh || (q.gap ? `${q.gap.before || ''}＿${q.gap.after || ''}` : '') || q.ask || p.pinyin || p.en || q.task || (q.explain && q.explain.zh) || '';
  return String(t).replace(/\s+/g, ' ').slice(0, 60);
}

// Adds the missed words to the list "Missed in tests" (made the first time), without repeats.
async function saveMissed(words) {
  const lists = await store.getLists();
  const old = lists.find((l) => l.name === MISSED_NAME);
  const have = new Set((old ? old.entries : []).filter((e) => !e.depth).map((e) => e.word));
  const fresh = words.filter((w) => !have.has(w.word));
  if (old && !fresh.length) return { list: old, added: 0 };
  const oldText = old && old.rawText ? old.rawText.replace(/\s*$/, '\n') : `# ${MISSED_NAME}\n`;
  const added = missedListText(fresh).split('\n').slice(1).filter(Boolean);
  const rawText = oldText + added.join('\n') + '\n';
  const result = readText(rawText, MISSED_NAME);
  const list = await store.saveList({ ...(old || { id: uid() }), name: MISSED_NAME, rawText, entries: withIds(result.entries, old ? old.entries : []) });
  return { list, added: fresh.length };
}

export default async function create(params) {
  const run = await store.getRun(params.runId);
  const test = run ? await store.getTest(run.testId) : null;
  if (!run || !test) {
    const el = h('section', { class: 'screen results-screen' }, h('div', { class: 'scroll' }, emptyState({ icon: 'target', title: 'Result not found', message: 'The test may have been deleted.' })), h('div', { class: 'footer' }, h('div', { class: 'footer-row' }, button({ label: 'Done', size: 'large', block: true, onTap: () => pop() }))));
    return { el, title: 'Results', swipeBack: false };
  }
  const qs = questions(test);
  const r = ring({ fraction: 0, size: 148, stroke: 12, label: '', color: 'var(--green)', labelSize: 30 });
  const titleEl = h('h1', { class: 'res-title' });
  const subEl = h('p', { class: 'res-sub' });
  const details = h('div', { class: 'trs-details' });
  const body = h('div', { class: 'results test-results' }, h('div', { class: 'res-hero' }, r.el, titleEl, subEl), details);
  let destroyed = false;

  const reviewAt = (i) => push('test-run', { runId: run.id, review: true, at: i }, { modal: true });

  async function draw() {
    const latest = (await store.getRun(run.id)) || run;
    if (destroyed) return;
    const answers = latest.answers || {};
    const sc = scoreRun(test, answers);
    const pct = sc.max ? Math.round((sc.points / sc.max) * 100) : 0;
    const head = headline(pct);
    r.set(pct / 100, `${formatPoints(sc.points)}/${formatPoints(sc.max)}`);
    titleEl.textContent = head.title;
    subEl.textContent = [`Bài ${test.lesson || ''}`.trim(), `Test ${test.set || ''} · ${test.setName || ''}`.trim(), latest.mode === 'exam' ? 'Exam' : 'Practice', `${pct}%`].filter(Boolean).join(' · ');

    const marks = qs.map((q) => markQuestion(q, answers[q.id]));
    const toMark = qs.map((q, i) => ({ q, i })).filter(({ i }) => marks[i].status === 'pending');

    const parts = section({
      header: 'Parts',
      children: sc.parts.map((p, i) =>
        row({
          title: `Part ${test.parts[i].id} · ${p.name}`,
          detail: `${formatPoints(p.points)} / ${formatPoints(p.max)}`,
          accessory: 'none',
        }),
      ),
    });

    const grammar = sc.grammar.length
      ? section({
          header: 'Grammar points',
          footer: 'Practise the points with the lowest score again.',
          children: sc.grammar.map((g) =>
            row({ title: [g.name, g.zh].filter(Boolean).join(' · '), detail: `${formatPoints(g.points)} / ${formatPoints(g.max)}`, accessory: 'none' }),
          ),
        })
      : null;

    const pending = toMark.length
      ? section({
          header: `To mark yourself (${toMark.length})`,
          footer: 'Compare your answer with the model and the marking guide, then give your mark. The score counts these as 0 until you do.',
          children: toMark.map(({ q, i }) => row({ icon: 'pencil', iconBg: 'var(--purple)', title: `Question ${q.label}`, subtitle: questionText(q), onTap: () => reviewAt(i) })),
        })
      : null;

    const words = missedWords(test, answers);
    const missed = words.length
      ? section({
          header: `Characters to write again (${words.length})`,
          footer: `“Save to a list” adds them to the list “${MISSED_NAME}”, so stroke order and the daily review drill them.`,
          children: [
            ...words.map((w) =>
              row({
                title: h('span', { class: 'ent-head' }, h('span', { class: 'ent-zh kai', lang: 'zh' }, w.word), w.pinyin ? h('span', { class: 'ent-py', lang: 'zh-Latn' }, w.pinyin) : null),
                subtitle: w.meaning || '',
                accessory: 'none',
              }),
            ),
            row({
              icon: 'plus',
              iconBg: 'var(--accent)',
              title: 'Save to a list',
              accent: true,
              onTap: async () => {
                const { list, added } = await saveMissed(words);
                toast(added ? `${added} added to “${MISSED_NAME}”` : 'They are in the list already');
                await pop();
                push('list', { listId: list.id });
              },
            }),
          ],
        })
      : null;

    const all = section({
      header: 'Every question',
      footer: 'Tap a question to see your answer, the right one and why.',
      children: qs.map((q, i) => {
        const m = marks[i];
        const st = STATUS[m.status] || STATUS.wrong;
        return row({
          icon: st.icon,
          iconBg: st.color,
          title: `${q.label} · ${questionText(q) || q.section.name}`,
          subtitle: `${st.text}${answers[q.id] && answers[q.id].hints ? ' · with hints' : ''}${answers[q.id] && answers[q.id].shown ? ' · answer shown' : ''}`,
          detail: `${formatPoints(m.points)}/${formatPoints(m.max)}`,
          onTap: () => reviewAt(i),
        });
      }),
    });

    details.replaceChildren(pending || '', parts, grammar || '', missed || '', all);
  }

  const scheduleDraw = debounce(() => !destroyed && draw(), 150);
  const unsubscribe = store.onChange(({ store: name, id }) => {
    if (name === 'testRuns' && (!id || id === run.id)) scheduleDraw();
  });
  await draw();

  const again = button({
    label: 'Take it again',
    icon: 'refresh',
    variant: 'secondary',
    size: 'large',
    block: true,
    onTap: () => replace('test-run', { testId: test.id, mode: run.mode }),
  });
  const done = button({ label: 'Done', size: 'large', block: true, onTap: () => pop() });
  const el = h(
    'section',
    { class: 'screen results-screen' },
    h('div', { class: 'scroll' }, h('div', { class: 'scroll-inner' }, body)),
    h('div', { class: 'footer' }, h('div', { class: 'footer-row stacked' }, again, done)),
  );

  return {
    el,
    title: 'Results',
    swipeBack: false,
    onDestroy() {
      destroyed = true;
      unsubscribe();
    },
  };
}
