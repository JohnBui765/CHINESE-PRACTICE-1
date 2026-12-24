// Taking a test: a full-screen modal, one question at a time, in the test's order (Remember →
// Create). Two ways (the owner's choice each time): Exam (marks at the end, each recording twice
// at most, a finished part locks, as the PDF says) and Practice (Check after each question, the
// recordings as often as you like). Hints cost points (js/core/tests.js hintCap). Every answer is
// saved at once, so closing the app loses nothing; Resume carries on.
// params: { testId, mode } a new run, or { runId } to resume one.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { button, iconButton, progressBar, emptyState, confirm, alert } from '../ui/components.js';
import { pop, replace } from '../ui/router.js';
import * as store from '../data/store.js';
import { strokeData } from '../data/strokes.js';
import { speak as tts, stop as stopSpeech } from '../ui/speech.js';
import { uid, debounce } from '../core/util.js';
import { questions, markQuestion, hintsFor, hintCap, formatPoints, SELF_MARKED, canOverride } from '../core/tests.js';
import { renderQuestion, markButtons } from '../ui/testq.js';

// A pause between the sentence and the question of a listening item, as in the owner's scripts
// (one "|" = a short pause).
const PAUSE_MS = 1500;
const EXAM_PLAYS = 2;

export default async function create(params) {
  let run = params.runId ? await store.getRun(params.runId) : null;
  const test = await store.getTest(run ? run.testId : params.testId);
  if (!test) {
    const el = h('section', { class: 'screen practice' }, h('div', { class: 'scroll' }, emptyState({ icon: 'target', title: 'Test not found', message: 'It may have been deleted.' })));
    return { el, title: 'Test', swipeBack: false };
  }
  const qs = questions(test);
  if (!run) {
    run = { id: uid(), testId: test.id, mode: params.mode === 'practice' ? 'practice' : 'exam', startedAt: Date.now(), at: 0, locked: [], answers: {}, checked: [] };
    await store.saveRun(run);
  }
  run.answers = run.answers || {};
  run.locked = run.locked || [];
  run.checked = run.checked || [];
  // Review (from the results): every answer shown with its mark; nothing can be changed but
  // the learner's own marks (self-marked questions, and "Mark it right" on a typed answer).
  const review = !!params.review && !!run.finishedAt;
  const exam = run.mode === 'exam' && !review;

  // The stroke data of every character to write, fetched once.
  const strokes = new Map();
  const toWrite = new Set(qs.filter((q) => q.kind === 'write' || q.kind === 'sum').flatMap((q) => [...String(q.answer || '')]));
  await Promise.all([...toWrite].map(async (ch) => strokes.set(ch, await strokeData(ch))));

  /* ---------- layout ---------- */
  const bar = progressBar(0);
  const counter = h('span', { class: 'pt-count tabular' });
  const closeBtn = iconButton({ icon: 'close', label: 'Close the test', variant: 'gray', onTap: () => close() });
  const top = h('header', { class: 'practice-top' }, closeBtn, h('div', { class: 'pt-progress' }, bar.el), counter);
  const where = h('div', { class: 'tr-where' });
  const stage = h('div', { class: 'tr-stage' });
  const scroller = h('div', { class: 'scroll practice-scroll' }, h('div', { class: 'tr-inner' }, where, stage));
  const costEl = h('div', { class: 'tr-cost' });
  const hintBtn = button({ label: 'Hint', icon: 'lightbulb', variant: 'tinted', onTap: () => useHint() });
  const backBtn = button({ label: 'Back', icon: 'chevronLeft', variant: 'gray', onTap: () => go(run.at - 1) });
  const primary = button({ label: 'Next', size: 'large', onTap: () => onPrimary() });
  const footer = h('footer', { class: 'tr-footer' }, costEl, h('div', { class: 'tr-actions' }, backBtn, hintBtn, primary));
  const el = h('section', { class: 'screen practice test-run' }, top, scroller, footer);

  let current = null; // the renderer of the question on screen
  let q = null;

  const save = debounce(() => store.saveRun(run).catch((err) => console.error(err)), 400);
  const saveNow = () => store.saveRun(run).catch((err) => console.error(err));

  const answerOf = (question) => run.answers[question.id] || {};
  const setAnswer = (question, patch) => {
    run.answers[question.id] = { ...answerOf(question), ...patch };
    save();
  };
  const isChecked = (question) => run.checked.includes(question.id);
  const isLocked = (question) => run.locked.includes(question.partIndex);

  /* ---------- listening ---------- */
  function playsLeft(question) {
    if (!exam) return Infinity;
    return Math.max(0, EXAM_PLAYS - (answerOf(question).plays || 0));
  }

  // Speaks the parts of a recording one after the other, with a pause between them. Called from a
  // tap, so iOS allows the first; the next ones follow it.
  function play(question, segments, { slow = false } = {}) {
    if (playsLeft(question) <= 0) return false;
    const s = store.settings();
    const rate = (Number(s.speechRate) || 0.9) * (slow ? 0.7 : 1);
    const parts = (segments || []).filter(Boolean);
    let i = 0;
    const next = () => {
      if (i >= parts.length) return;
      const text = parts[i++];
      tts(text, { rate, voiceURI: s.voiceURI, onEnd: () => (i < parts.length ? setTimeout(next, PAUSE_MS) : null) });
    };
    next();
    if (exam) setAnswer(question, { plays: (answerOf(question).plays || 0) + 1 });
    return true;
  }

  /* ---------- one question ---------- */
  function show(index) {
    if (current) current.destroy();
    stopSpeech();
    run.at = Math.max(0, Math.min(qs.length - 1, index));
    q = qs[run.at];
    const part = test.parts[q.partIndex];
    const sec = q.section;
    where.replaceChildren(
      h('div', { class: 'tr-part' }, `Part ${part.id} · ${part.name}`, part.note ? h('span', { class: 'tr-part-note' }, ` · ${part.note}`) : null),
      h('div', { class: 'tr-section' }, h('b', null, /–/.test(sec.id) ? `${sec.id} · ` : `${sec.id} · `), sec.name),
      sec.note || sec.scoring ? h('div', { class: 'tr-note' }, [sec.note, sec.scoring].filter(Boolean).join(' · ')) : null,
    );
    const ctx = {
      answer: answerOf(q),
      settings: store.settings(),
      strokes,
      onChange: (patch) => setAnswer(q, patch),
      play: (segments, opts) => play(q, segments, opts),
      playsLeft: () => playsLeft(q),
    };
    current = renderQuestion(q, ctx);
    stage.replaceChildren(current.el);
    // Hints already used (Back, a resumed run) are shown again.
    const used = answerOf(q).hints || 0;
    hintsFor(q)
      .slice(0, used)
      .forEach((x) => current.hint(x.kind));
    if (review || isChecked(q) || isLocked(q)) {
      current.lock();
      if (review || isChecked(q)) showCheck();
    }
    scroller.scrollTop = 0;
    updateChrome();
  }

  function showCheck() {
    current.reveal();
    const m = markQuestion(q, answerOf(q));
    const box = h(
      'div',
      { class: ['tr-mark', m.status] },
      icon(m.status === 'right' ? 'checkCircle' : m.status === 'part' || m.status === 'self' ? 'pencil' : 'xCircle', { size: 24 }),
      h('span', null, SELF_MARKED.has(q.kind) && m.status !== 'self' ? 'Mark it yourself:' : `${formatPoints(m.points)} of ${formatPoints(m.max)} ${m.max === 1 ? 'point' : 'points'}`),
    );
    stage.appendChild(box);
    if (review && canOverride(q) && (m.status === 'wrong' || m.status === 'part' || m.status === 'self')) {
      const mine = m.status === 'self';
      stage.appendChild(
        h(
          'div',
          { class: 'tr-self' },
          h('p', { class: 'tr-self-note' }, mine ? 'You marked this answer right yourself.' : 'Is your answer right in a way the key does not list? You can mark it right yourself.'),
          button({
            label: mine ? 'Use the key’s mark again' : 'Mark it right',
            icon: mine ? 'arrowUturnLeft' : 'checkCircle',
            variant: 'tinted',
            onTap: () => {
              setAnswer(q, { self: mine ? null : Number(q.points) || 0 });
              saveNow();
              show(run.at);
            },
          }),
        ),
      );
    }
    if (SELF_MARKED.has(q.kind)) {
      const host = h('div', { class: 'tr-self' });
      const draw = () =>
        host.replaceChildren(
          markButtons(q, answerOf(q).self, (v) => {
            setAnswer(q, { self: v });
            draw();
            box.querySelector('span').textContent = `${formatPoints(Math.min(v, hintCap(q.points, answerOf(q).hints || 0)))} of ${formatPoints(q.points)} points`;
          }),
        );
      draw();
      stage.appendChild(host);
    }
  }

  function updateChrome() {
    bar.set((run.at + 1) / qs.length);
    counter.textContent = `${run.at + 1}/${qs.length}`;
    const prev = qs[run.at - 1];
    backBtn.disabled = run.at === 0 || (exam && prev && isLocked(prev));
    const a = answerOf(q);
    const hints = hintsFor(q);
    const used = a.hints || 0;
    const done = isChecked(q) || isLocked(q) || a.shown;
    const next = hints[used];
    hintBtn.hidden = false;
    hintBtn.disabled = done || SELF_MARKED.has(q.kind) && !next;
    hintBtn.querySelector('span').textContent = next ? 'Hint' : 'Show answer';
    if (SELF_MARKED.has(q.kind)) hintBtn.hidden = true;
    const cap = hintCap(q.points, used, a.shown);
    costEl.textContent = a.shown ? 'Answer shown: this question gives no points.' : used ? `With ${used === 1 ? 'a hint' : `${used} hints`}, this question gives at most ${formatPoints(cap)} of ${formatPoints(q.points)}.` : `${formatPoints(q.points)} ${q.points === 1 ? 'point' : 'points'}${next ? ' · a hint halves it' : ''}`;
    const last = run.at === qs.length - 1;
    const endOfPart = last || qs[run.at + 1].partIndex !== q.partIndex;
    if (review) {
      hintBtn.hidden = true;
      backBtn.disabled = run.at === 0;
      costEl.textContent = 'Review: your answers with the key’s marks.';
      primary.querySelector('span').textContent = last ? 'Back to the results' : 'Next';
      return;
    }
    let label;
    if (!exam && !isChecked(q)) label = 'Check';
    else if (last) label = 'Finish the test';
    else if (exam && endOfPart && !isLocked(q)) label = 'Finish this part';
    else label = 'Next';
    primary.querySelector('span').textContent = label;
  }

  async function useHint() {
    const a = answerOf(q);
    const hints = hintsFor(q);
    const used = a.hints || 0;
    if (used < hints.length) {
      setAnswer(q, { hints: used + 1 });
      current.hint(hints[used].kind);
    } else {
      const ok = await confirm({ title: 'Show the answer?', message: 'This question will give no points.', confirmLabel: 'Show it' });
      if (!ok) return;
      setAnswer(q, { ...current.answer(), shown: true });
      if (!run.checked.includes(q.id)) run.checked.push(q.id);
      saveNow();
      showCheck();
    }
    updateChrome();
  }

  async function onPrimary() {
    if (review) {
      if (run.at === qs.length - 1) return close();
      return go(run.at + 1);
    }
    setAnswer(q, current.answer());
    if (!exam && !isChecked(q)) {
      run.checked.push(q.id);
      await saveNow();
      showCheck();
      updateChrome();
      return;
    }
    const last = run.at === qs.length - 1;
    const endOfPart = last || qs[run.at + 1].partIndex !== q.partIndex;
    if (exam && endOfPart && !isLocked(q)) {
      const part = test.parts[q.partIndex];
      const empty = qs.filter((x) => x.partIndex === q.partIndex && markQuestion(x, answerOf(x)).status === 'empty').length;
      const ok = await confirm({
        title: `Finish Part ${part.id} · ${part.name}?`,
        message: `${empty ? `${empty} ${empty === 1 ? 'question has' : 'questions have'} no answer. ` : ''}You can't come back to this part, as on the paper test.`,
        confirmLabel: 'Finish it',
      });
      if (!ok) return;
      run.locked.push(q.partIndex);
    }
    if (last) return finish();
    go(run.at + 1);
  }

  function go(index) {
    if (index < 0 || index >= qs.length) return;
    if (!review) setAnswer(q, current.answer());
    show(index);
  }

  async function finish() {
    run.finishedAt = Date.now();
    await saveNow();
    stopSpeech();
    await replace('test-results', { runId: run.id });
  }

  async function close() {
    if (!review) setAnswer(q, current.answer());
    await saveNow();
    stopSpeech();
    pop();
  }

  show(review ? Number(params.at) || 0 : run.at || 0);

  return {
    el,
    title: test.title || 'Test',
    swipeBack: false,
    onDestroy() {
      if (current) current.destroy();
      stopSpeech();
    },
    beforeLeave() {
      if (q && current && !review) setAnswer(q, current.answer());
      saveNow();
      return true;
    },
  };
}

// Shown when a test cannot be started (kept small: the Tests screen checks first).
export function cannotStart(message) {
  return alert({ title: 'This test cannot start', message });
}
