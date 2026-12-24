// Tests: the owner's unit tests (HSK 1, three sets for Bài 1–15: with listening, multiple
// choice and writing, grammar), opened from test files, grouped by lesson. Opened from the
// Lists tab. A tap opens the test (screens/test.js).
import { h } from '../ui/dom.js';
import { screen, section, row, emptyState, alert, toast, badge, sheet, textArea, button } from '../ui/components.js';
import { push } from '../ui/router.js';
import { pickFiles, readTextFile } from '../ui/files.js';
import { copyText } from '../ui/clipboard.js';
import * as store from '../data/store.js';
import { readTests, groupByLesson, scoreRun, formatPoints, questions } from '../core/tests.js';
import { debounce, plural, formatDate } from '../core/util.js';

export const SET_LOOK = {
  1: { icon: 'headphones', color: 'var(--blue)' },
  2: { icon: 'target', color: 'var(--green)' },
  3: { icon: 'textInput', color: 'var(--purple)' },
};

let promptText = null;
export async function loadPrompt() {
  if (promptText !== null) return promptText;
  try {
    const res = await fetch('prompts/tests.txt');
    promptText = res.ok ? await res.text() : '';
  } catch {
    promptText = '';
  }
  return promptText;
}

// Opens test files (one test or a bundle each) and saves the tests in them.
export async function importTests() {
  const files = await pickFiles('.json,application/json');
  if (!files.length) return;
  const texts = [];
  for (const file of files) texts.push({ name: file.name, text: await readTextFile(file) });
  return saveFound(texts);
}

// Reads texts ({ name, text }: a file, or a pasted AI reply) and saves the tests in them.
// Returns how many tests were saved.
async function saveFound(texts) {
  const found = [];
  const problems = [];
  for (const { name, text } of texts) {
    const r = readTests(text);
    found.push(...r.tests);
    problems.push(...r.problems.map((p) => (texts.length > 1 ? `${name}: ${p}` : p)));
  }
  if (found.length) {
    const existing = new Set((await store.getTests()).map((t) => t.id));
    const replaced = found.filter((t) => existing.has(t.id)).length;
    await store.saveTests(found);
    toast(`${plural(found.length, 'test')} added${replaced ? `, ${replaced} of them replaced` : ''}`);
  }
  if (problems.length) {
    const shown = problems.slice(0, 6).join('\n');
    await alert({ title: found.length ? 'Some things need a look' : 'No tests in this file', message: problems.length > 6 ? `${shown}\n… and ${problems.length - 6} more.` : shown });
  }
  return found.length;
}

// A sheet to paste a test: the AI's reply to prompts/tests.txt (code fences are fine).
function pasteTest() {
  const area = textArea({ rows: 10, placeholder: 'Paste the AI’s reply (the JSON) here' });
  const input = area.tagName === 'TEXTAREA' ? area : area.querySelector('textarea');
  const add = button({
    label: 'Add the test',
    icon: 'plus',
    size: 'large',
    block: true,
    onTap: async () => {
      const text = input ? input.value : '';
      if (!text.trim()) return;
      if (await saveFound([{ name: 'Pasted', text }])) s.close();
    },
  });
  const s = sheet({ title: 'Paste a test', content: [h('p', { class: 'tests-paste-note' }, 'A long test can come in several replies: paste them one under the other.'), area, add] });
  if (input) setTimeout(() => input.focus(), 350);
}

// "Best 86/100 · 24 Dec", "In progress: 12 of 66", "Not taken yet".
export function runSummary(test, runs) {
  const done = runs.filter((r) => r.finishedAt);
  const open = runs.find((r) => !r.finishedAt);
  const bits = [];
  if (open) bits.push(`In progress: ${(open.at || 0) + 1} of ${questions(test).length}`);
  if (done.length) {
    const scores = done.map((r) => ({ r, s: scoreRun(test, r.answers) }));
    const best = scores.reduce((a, b) => (b.s.points > a.s.points ? b : a));
    bits.push(`Best ${formatPoints(best.s.points)}/${formatPoints(best.s.max)} · ${formatDate(done[0].finishedAt)}`);
  }
  return bits.join(' · ') || 'Not taken yet';
}

export default async function create() {
  const host = h('div', { class: 'tests-groups' });
  const empty = emptyState({
    icon: 'target',
    title: 'No tests yet',
    message: 'Open your test files (.json). One file can hold one test or all of them. The HSK 1 tests for Bài 1–15 come as one file.',
    action: { label: 'Open test files', icon: 'plus', onTap: () => importTests() },
  });
  // The prompt is loaded now, so the copy happens inside the tap (iPhone requires that).
  loadPrompt();
  const promptRow = row({
    icon: 'sparkles',
    iconBg: 'var(--orange)',
    title: 'Copy the AI prompt for a new test',
    subtitle: 'Paste it into an AI chat with your test and its answer key, then paste the reply here.',
    onTap: async () => {
      if (promptText && (await copyText(promptText))) toast('Prompt copied');
      else toast('Could not copy the prompt', { icon: 'xCircle', tone: 'red' });
    },
  });
  const pasteRow = row({ icon: 'clipboard', iconBg: 'var(--blue)', title: 'Paste a test', subtitle: 'The AI’s reply to the prompt', onTap: pasteTest });
  const openRow = row({ icon: 'upload', iconBg: 'var(--green)', title: 'Open test files', subtitle: '.json files, several at once', onTap: () => importTests() });
  const extras = section({ header: 'Add tests', children: [openRow, pasteRow, promptRow] });

  const s = screen({
    title: 'Tests',
    subtitle: '测验 · your unit tests, with listening and writing',
    back: { label: 'Lists' },
    actions: [{ icon: 'plus', ariaLabel: 'Open test files', onTap: () => importTests() }],
    className: 'tests-screen',
    body: [host, empty, extras],
  });

  let destroyed = false;
  let visible = true;
  let dirty = false;

  async function load() {
    const [tests, runs] = await Promise.all([store.getTests(), store.getRuns()]);
    if (destroyed) return;
    dirty = false;
    const byTest = new Map();
    for (const r of runs) {
      if (!byTest.has(r.testId)) byTest.set(r.testId, []);
      byTest.get(r.testId).push(r);
    }
    host.replaceChildren(
      ...groupByLesson(tests).map((g) =>
        section({
          header: [g.lesson ? `Bài ${g.lesson}` : 'Other', g.title, g.english].filter(Boolean).join(' · '),
          children: g.tests.map((t) => {
            const look = SET_LOOK[t.set] || { icon: 'target', color: 'var(--gray)' };
            const mine = byTest.get(t.id) || [];
            const open = mine.some((r) => !r.finishedAt);
            return row({
              icon: look.icon,
              iconBg: look.color,
              title: `Test ${t.set || ''} · ${t.setName || 'Test'}`.replace('Test  · ', 'Test · '),
              subtitle: runSummary(t, mine),
              detail: open ? badge('Resume', 'orange') : null,
              onTap: () => push('test', { testId: t.id }),
            });
          }),
        }),
      ),
    );
    empty.hidden = tests.length > 0;
  }

  const scheduleLoad = debounce(() => {
    if (destroyed) return;
    if (visible) load();
    else dirty = true;
  }, 120);
  const unsubscribe = store.onChange(({ store: name }) => {
    if (name === 'tests' || name === 'testRuns' || name === 'all') scheduleLoad();
  });

  try {
    await load();
  } catch (err) {
    console.error(err);
  }

  return {
    el: s.el,
    title: 'Tests',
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
