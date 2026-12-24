// The questions of a test on screen (the Tests screen's runner and its review): one renderer per
// kind of question (js/core/tests.js lists them). A renderer gets the question and a context and
// returns { el, answer(), reveal(), hint(kind), lock(), destroy() }:
//   answer()   the answer as markQuestion takes it (also saved after every change: ctx.onChange)
//   reveal()   shows the right answer and the key's explanation under the question
//   hint(kind) applies one of hintsFor(q)'s hints ('pinyin', 'fewer', 'start', 'outline', …)
//   lock()     no more changes (a checked answer, a locked part, the review)
import { h } from './dom.js';
import { icon } from './icons.js';
import { button, textField, textArea } from './components.js';
import { gridBox, borrowWriter } from './strokes.js';
import { fewerOptions, firstChars, markQuestion, formatPoints, compareTyped, normalizeZh } from '../core/tests.js';

const CJK = /[\u3400-\u9fff\u3007]/;
// A character counts as written when it was finished with at most this many refused strokes.
export const MAX_SLIPS = 2;
const RELEASE_MS = 450;

const zh = (text, cls = '') => h('span', { class: ['kai', cls], lang: 'zh-CN' }, text);
const isZh = (text) => CJK.test(String(text || ''));

export function boxSize(count, max = 150) {
  const width = Math.min(typeof innerWidth === 'number' ? innerWidth : 390, 520) - 48;
  return Math.max(64, Math.min(max, Math.floor((width - (count - 1) * 8) / Math.max(1, count))));
}

/* ---------- shared pieces ---------- */

// The play button of a listening question. ctx.play(segments, { slow }) speaks them and returns
// false when it may not (no plays left); ctx.playsLeft() is the number left (Infinity in practice).
function audioRow(q, ctx) {
  const left = h('span', { class: 'tq-plays' });
  const update = () => {
    const n = ctx.playsLeft();
    left.textContent = n === Infinity ? '' : n === 0 ? 'Played twice' : n === 1 ? '1 play left' : `${n} plays left`;
    play.disabled = n === 0;
    slow.disabled = n === 0;
  };
  const play = button({ label: 'Play', icon: 'speaker', variant: 'tinted', onTap: () => ctx.play(q.audio, { slow: false }) && update() });
  const slow = button({ label: 'Slower', icon: 'speaker', variant: 'plain', onTap: () => ctx.play(q.audio, { slow: true }) && update() });
  update();
  return h('div', { class: 'tq-audio' }, play, slow, left);
}

function label(text) {
  return text ? h('div', { class: 'tq-ask' }, text) : null;
}

// The key's explanation: the sentence, its pinyin and English, a note, and why the other
// options are wrong.
export function explainBlock(q, { pick } = {}) {
  const ex = q.explain || {};
  const rows = [];
  if (ex.zh) rows.push(h('div', { class: 'tq-ex-zh' }, zh(ex.zh)));
  if (ex.pinyin) rows.push(h('div', { class: 'tq-ex-py' }, ex.pinyin));
  if (ex.en) rows.push(h('div', { class: 'tq-ex-en' }, ex.en));
  if (ex.note) rows.push(h('div', { class: 'tq-ex-note' }, ex.note));
  if (ex.why) {
    const keys = Object.keys(ex.why).sort((a, b) => (a === pick ? -1 : b === pick ? 1 : a.localeCompare(b)));
    for (const k of keys) rows.push(h('div', { class: ['tq-ex-why', k === pick && 'mine'] }, h('b', null, `${k} `), ex.why[k]));
  }
  return rows.length ? h('div', { class: 'tq-explain' }, rows) : null;
}

function rightAnswers(q) {
  const list = q.answers || [];
  if (!list.length) return null;
  return h('div', { class: 'tq-right' }, h('div', { class: 'tq-right-label' }, list.length > 1 ? 'Right answers' : 'Right answer'), list.map((a) => h('div', { class: 'tq-right-zh' }, zh(a))));
}

// A text field for Chinese: the iPhone's Chinese keyboard types it.
function zhField(value, onInput, { placeholder = 'Type in Chinese', className = '' } = {}) {
  const field = textField({ value: value || '', placeholder, onInput, className: ['tq-field', className].join(' ') });
  const input = field.tagName === 'INPUT' ? field : field.querySelector('input');
  if (input) {
    input.setAttribute('lang', 'zh-CN');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('spellcheck', 'false');
  }
  return { field, input };
}

/* ---------- stroke boxes ---------- */

// Boxes in which the characters of `word` are written, one after the other, checked by Hanzi
// Writer against the app's stroke data. A refused stroke is a slip; a character with more than
// MAX_SLIPS slips, or skipped ("I can't write it"), counts as wrong. onDone(chars) at the end.
function strokeBoxes(word, ctx, saved, onChange) {
  const chars = [...word];
  const size = boxSize(chars.length);
  const boxes = chars.map(() => gridBox(size));
  const status = h('div', { class: 'tq-wstatus', 'aria-live': 'polite' });
  const results = (saved && saved.chars ? saved.chars.slice() : []).slice(0, chars.length);
  const leases = [];
  let writer = null;
  let index = results.length;
  let slips = 0;
  let locked = false;
  let outline = false;
  let revealed = false;

  const skipBtn = button({ label: "I can't write it", variant: 'plain', size: 'small', onTap: () => skip() });
  const againBtn = button({ label: 'Start again', icon: 'refresh', variant: 'plain', size: 'small', onTap: () => restart() });
  const el = h('div', { class: 'tq-write' }, h('div', { class: 'tq-boxes' }, boxes.map((b) => b.el)), status, h('div', { class: 'tq-wbtns' }, skipBtn, againBtn));

  function say(text, wrong = false) {
    status.textContent = text;
    status.classList.toggle('wrong', wrong);
  }

  function showDone(i, ok) {
    boxes[i].el.classList.toggle('tq-ok', !!ok);
    boxes[i].el.classList.toggle('tq-bad', !ok);
  }

  function drawStill(i) {
    const data = ctx.strokes.get(chars[i]);
    if (!data) return;
    const lease = borrowWriter(boxes[i], chars[i], data, { size, outline: false });
    leases.push(lease);
    lease.writer.showCharacter({ duration: 0 });
  }

  function start(i) {
    index = i;
    slips = 0;
    outline = false;
    boxes.forEach((b, j) => b.el.classList.toggle('tq-active', j === i && !locked));
    if (i >= chars.length) {
      say(`Done: ${results.filter((r) => r.ok).length} of ${chars.length} right.`);
      skipBtn.hidden = true;
      return;
    }
    skipBtn.hidden = locked;
    const data = ctx.strokes.get(chars[i]);
    if (!data) {
      say('There is no stroke data for this character.', true);
      results[i] = { ch: chars[i], ok: false, mistakes: 0, gaveUp: true };
      onChange(results.slice());
      return start(i + 1);
    }
    const lease = borrowWriter(boxes[i], chars[i], data, { size, outline: false });
    leases.push(lease);
    writer = lease.writer;
    say(chars.length > 1 ? `Character ${i + 1} of ${chars.length}` : 'Write it here');
    writer.quiz({
      leniency: Number(ctx.settings.writeLeniency) || 1,
      showHintAfterMisses: false,
      highlightOnComplete: false,
      acceptBackwardsStrokes: false,
      onMistake: () => {
        slips += 1;
        say(slips > MAX_SLIPS ? `${slips} strokes refused: this one counts as wrong.` : 'Not that stroke. Try again.', true);
      },
      onCorrectStroke: () => say(chars.length > 1 ? `Character ${i + 1} of ${chars.length}` : 'Keep going'),
      onComplete: () => {
        const ok = slips <= MAX_SLIPS && !outline;
        results[i] = { ch: chars[i], ok, mistakes: slips, outline };
        showDone(i, ok);
        onChange(results.slice());
        start(i + 1);
      },
    });
  }

  function skip() {
    if (locked || index >= chars.length) return;
    try {
      writer && writer.cancelQuiz();
    } catch {
      /* no quiz */
    }
    results[index] = { ch: chars[index], ok: false, mistakes: slips, gaveUp: true };
    showDone(index, false);
    onChange(results.slice());
    start(index + 1);
  }

  function restart() {
    if (locked) return;
    try {
      writer && writer.cancelQuiz();
    } catch {
      /* no quiz */
    }
    leases.splice(0).forEach((l) => l.release());
    results.length = 0;
    boxes.forEach((b) => b.el.classList.remove('tq-ok', 'tq-bad'));
    onChange([]);
    start(0);
  }

  // Characters already written (a resumed run, Back): drawn still, with their marks.
  // A question shown locked (a finished part, a checked answer, the review) starts no quiz; one
  // revealed at once draws the answer instead.
  queueMicrotask(() => {
    if (revealed) return;
    results.forEach((r, i) => {
      drawStill(i);
      showDone(i, r && r.ok);
    });
    if (locked) {
      const n = results.filter((r) => r && r.ok).length;
      say(results.length ? `${n} of ${chars.length} right.` : 'Not written.');
      return;
    }
    start(results.length);
  });

  return {
    el,
    showOutline() {
      if (writer && index < chars.length) {
        outline = true;
        writer.showOutline();
      }
    },
    // Draws every character (the answer): the ones still to write are marked wrong.
    reveal() {
      revealed = true;
      this.lock();
      chars.forEach((ch, i) => {
        if (!results[i]) {
          results[i] = { ch, ok: false, mistakes: 0, gaveUp: true };
          showDone(i, false);
        }
        const data = ctx.strokes.get(ch);
        if (!data) return;
        const lease = borrowWriter(boxes[i], ch, data, { size, outline: false });
        leases.push(lease);
        lease.writer.animateCharacter();
      });
    },
    lock() {
      locked = true;
      try {
        writer && writer.cancelQuiz();
      } catch {
        /* no quiz */
      }
      skipBtn.hidden = true;
      againBtn.hidden = true;
      boxes.forEach((b) => b.el.classList.remove('tq-active'));
    },
    results: () => results.slice(),
    destroy() {
      try {
        writer && writer.cancelQuiz();
      } catch {
        /* no quiz */
      }
      setTimeout(() => leases.forEach((l) => l.release()), RELEASE_MS);
    },
  };
}

/* ---------- the renderers ---------- */

function renderChoice(q, ctx) {
  const a = { ...(ctx.answer || {}) };
  const ex = q.explain || {};
  const parts = [label(q.ask)];
  if (q.audio && q.audio.length) parts.push(audioRow(q, ctx));
  const heard = h('div', { class: 'tq-heard', hidden: true }, zh(q.audio ? q.audio.join(' ') : ''));
  parts.push(heard);
  let gapEl = null;
  let slotBtns = [];
  if (q.place) {
    // "Where does the word go?": the slots A, B, C are the options, inside the sentence.
    const p = q.place;
    const sentence = [];
    p.pieces.forEach((piece, i) => {
      if (piece) sentence.push(zh(piece, 'tq-piece'));
      const key = (q.options[i] || {}).key;
      if (i < p.pieces.length - 1 && key) {
        const b = h('button', { type: 'button', class: 'tq-slot', dataset: { key }, onClick: () => choose(key) }, key);
        slotBtns.push(b);
        sentence.push(b);
      }
    });
    parts.push(h('div', { class: 'tq-place-word' }, '(', zh(p.word), ')'));
    parts.push(h('div', { class: 'tq-sentence' }, sentence));
  } else if (q.gap) {
    gapEl = h('span', { class: 'tq-gap' }, '');
    parts.push(h('div', { class: 'tq-sentence' }, zh(q.gap.before), gapEl, zh(q.gap.after)));
  } else if (q.prompt && q.prompt.zh) {
    parts.push(h('div', { class: 'tq-big' }, zh(q.prompt.zh)));
  }
  const py = h('div', { class: 'tq-py', hidden: true }, ex.pinyin || '');
  parts.push(py);
  if (q.prompt && q.prompt.en) parts.push(h('div', { class: 'tq-en' }, q.prompt.en));
  const tiles = q.place
    ? []
    : q.options.map((o) =>
        h(
          'button',
          { type: 'button', class: ['tq-option', isZh(o.text) && 'zh'], dataset: { key: o.key }, onClick: () => choose(o.key) },
          h('span', { class: 'tq-key' }, o.key),
          isZh(o.text) ? zh(o.text) : h('span', null, o.text),
          o.gloss ? h('span', { class: 'tq-gloss', hidden: true }, o.gloss) : null,
        ),
      );
  if (tiles.length) parts.push(h('div', { class: ['tq-options', tiles.length > 3 && 'four'] }, tiles));
  const exHost = h('div', { class: 'tq-exhost' });
  parts.push(exHost);
  const el = h('div', { class: 'tq tq-choice' }, parts);
  let locked = false;

  function paint() {
    const all = [...tiles, ...slotBtns];
    for (const b of all) b.classList.toggle('selected', b.dataset.key === a.pick);
    if (gapEl) {
      const o = q.options.find((x) => x.key === a.pick);
      gapEl.textContent = o ? (o.text === '–' ? '–' : o.text) : '';
      gapEl.classList.toggle('filled', !!o);
    }
    if (q.place) {
      for (const b of slotBtns) b.textContent = b.dataset.key === a.pick ? `${b.dataset.key} ${q.place.word}` : b.dataset.key;
    }
  }

  function choose(key) {
    if (locked) return;
    a.pick = key;
    paint();
    ctx.onChange({ ...a });
  }

  paint();
  return {
    el,
    answer: () => ({ ...a }),
    hint(kind) {
      if (kind === 'heard') heard.hidden = false;
      else if (kind === 'pinyin') py.hidden = false;
      else if (kind === 'fewer') {
        for (const key of fewerOptions(q)) {
          const b = [...tiles, ...slotBtns].find((x) => x.dataset.key === key);
          if (b) {
            b.disabled = true;
            b.classList.add('gone');
          }
          if (a.pick === key) {
            a.pick = null;
            paint();
            ctx.onChange({ ...a });
          }
        }
      }
    },
    reveal() {
      this.lock();
      heard.hidden = false;
      for (const b of [...tiles, ...slotBtns]) {
        b.classList.toggle('right', b.dataset.key === q.answer);
        b.classList.toggle('wrong', b.dataset.key === a.pick && a.pick !== q.answer);
      }
      tiles.forEach((t) => t.querySelector('.tq-gloss') && (t.querySelector('.tq-gloss').hidden = false));
      if (gapEl) {
        const right = q.options.find((x) => x.key === q.answer);
        if (a.pick !== q.answer && right) gapEl.after(h('span', { class: 'tq-gap-right' }, zh(right.text)));
      }
      exHost.replaceChildren(explainBlock(q, { pick: a.pick }) || '');
    },
    lock() {
      locked = true;
      el.classList.add('locked');
    },
    destroy() {},
  };
}

function renderTrueFalse(q, ctx) {
  const a = { ...(ctx.answer || {}) };
  const passage = (q.section && q.section.passage) || null;
  const pyEl = h('div', { class: 'tq-py', hidden: true }, passage ? passage.pinyin : '');
  const enEl = h('div', { class: 'tq-en', hidden: true }, passage ? passage.en : '');
  const text = passage
    ? h(
        'div',
        { class: 'tq-passage' },
        passage.zh.map((line) => h('p', null, zh(line))),
        (passage.names || []).map((n) => h('div', { class: 'tq-names' }, n)),
        pyEl,
        enEl,
      )
    : null;
  const yes = h('button', { type: 'button', class: 'tq-option tf', onClick: () => pick(true) }, h('span', { class: 'tq-key' }, 'T'), 'True');
  const no = h('button', { type: 'button', class: 'tq-option tf', onClick: () => pick(false) }, h('span', { class: 'tq-key' }, 'F'), 'False');
  const exHost = h('div', { class: 'tq-exhost' });
  const el = h('div', { class: 'tq tq-tf' }, text, h('div', { class: 'tq-statement' }, q.prompt.en), h('div', { class: 'tq-options two' }, yes, no), exHost);
  let locked = false;
  const paint = () => {
    yes.classList.toggle('selected', a.pick === true);
    no.classList.toggle('selected', a.pick === false);
  };
  function pick(v) {
    if (locked) return;
    a.pick = v;
    paint();
    ctx.onChange({ ...a });
  }
  paint();
  return {
    el,
    answer: () => ({ ...a }),
    hint(kind) {
      if (kind === 'passage') pyEl.hidden = false;
      if (kind === 'english') enEl.hidden = false;
    },
    reveal() {
      this.lock();
      yes.classList.toggle('right', q.answer === true);
      no.classList.toggle('right', q.answer === false);
      yes.classList.toggle('wrong', a.pick === true && q.answer !== true);
      no.classList.toggle('wrong', a.pick === false && q.answer !== false);
      pyEl.hidden = false;
      enEl.hidden = false;
      exHost.replaceChildren(explainBlock(q) || '');
    },
    lock() {
      locked = true;
      el.classList.add('locked');
    },
    destroy() {},
  };
}

function renderWrite(q, ctx) {
  const ex = q.explain || {};
  const parts = [];
  if (q.audio && q.audio.length) {
    parts.push(label('Write what you hear'), audioRow(q, ctx));
  } else {
    parts.push(label(q.review ? `Write the characters · ↺ ${q.review}` : 'Write the characters'));
    if (q.prompt && q.prompt.pinyin) parts.push(h('div', { class: 'tq-pyprompt' }, q.prompt.pinyin));
    if (q.prompt && q.prompt.en) parts.push(h('div', { class: 'tq-en' }, q.prompt.en));
  }
  const py = h('div', { class: 'tq-py', hidden: true }, ex.pinyin || '');
  parts.push(py);
  const boxes = strokeBoxes(q.answer, ctx, ctx.answer, (chars) => ctx.onChange({ chars }));
  parts.push(boxes.el);
  const exHost = h('div', { class: 'tq-exhost' });
  parts.push(exHost);
  const el = h('div', { class: 'tq tq-writeq' }, parts);
  return {
    el,
    answer: () => ({ chars: boxes.results() }),
    hint(kind) {
      if (kind === 'pinyin') py.hidden = false;
      if (kind === 'outline') boxes.showOutline();
    },
    reveal() {
      boxes.reveal();
      py.hidden = false;
      exHost.replaceChildren(h('div', { class: 'tq-explain' }, h('div', { class: 'tq-ex-zh' }, zh(q.answer)), [q.prompt && q.prompt.pinyin ? '' : ex.pinyin, q.prompt && q.prompt.en ? '' : ex.en].filter(Boolean).map((t) => h('div', { class: 'tq-ex-py' }, t))));
    },
    lock: () => boxes.lock(),
    destroy: () => boxes.destroy(),
  };
}

function typedPrompt(q) {
  const p = q.prompt || {};
  const out = [];
  if (p.tiles && p.tiles.length) out.push(h('div', { class: 'tq-tiles' }, p.tiles.map((t) => h('span', { class: 'tq-tile' }, t))));
  if (p.zh) out.push(h('div', { class: 'tq-big' }, p.lead ? h('span', { class: 'tq-lead' }, p.lead, ' ') : null, zh(p.zh)));
  if (p.pinyin) out.push(h('div', { class: 'tq-pyprompt' }, p.pinyin));
  if (p.instruction) out.push(h('div', { class: 'tq-instruction' }, '→ ', p.instruction));
  if (p.pattern) out.push(h('div', { class: 'tq-pattern' }, 'Use ', h('b', null, p.pattern)));
  if (p.en) out.push(h('div', { class: 'tq-en' }, p.en));
  return out;
}

function renderType(q, ctx) {
  const a = { ...(ctx.answer || {}) };
  const ex = q.explain || {};
  const py = h('div', { class: 'tq-py', hidden: true }, ex.pinyin || '');
  const start = h('div', { class: 'tq-start', hidden: true });
  const { field, input } = zhField(a.text, (v) => {
    a.text = typeof v === 'string' ? v : v && v.target ? v.target.value : input.value;
    ctx.onChange({ ...a });
  });
  const exHost = h('div', { class: 'tq-exhost' });
  const el = h('div', { class: 'tq tq-type' }, label(q.section && q.section.name), typedPrompt(q), py, start, field, exHost);
  return {
    el,
    answer: () => ({ ...a, text: input ? input.value : a.text }),
    hint(kind) {
      if (kind === 'pinyin') py.hidden = false;
      if (kind === 'start') {
        start.hidden = false;
        start.replaceChildren('It starts with ', zh(firstChars(q)));
      }
    },
    reveal() {
      this.lock();
      const c = compareTyped(input ? input.value : a.text, q.answers);
      field.classList.add(c.result === 'right' ? 'right' : c.result === 'part' ? 'part' : 'wrong');
      exHost.replaceChildren(rightAnswers(q) || '', explainBlock(q) || '');
    },
    lock() {
      if (input) input.readOnly = true;
      el.classList.add('locked');
    },
    focus: () => input && input.focus(),
    destroy() {},
  };
}

function renderGaps(q, ctx) {
  const a = { gaps: [], ...(ctx.answer || {}) };
  const ex = q.explain || {};
  const inputs = [];
  let g = 0;
  const sentence = q.parts.map((p) => {
    if (p !== null) return zh(p, 'tq-piece');
    const i = g++;
    const len = [...(q.answers[i] || '')].length || 1;
    const input = h('input', {
      type: 'text',
      class: 'tq-gapin',
      lang: 'zh-CN',
      autocomplete: 'off',
      autocorrect: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      value: a.gaps[i] || '',
      placeholder: '□'.repeat(len),
      style: { width: `${Math.max(2.2, len * 1.25 + 0.8)}em` },
      onInput: () => {
        a.gaps[i] = input.value;
        ctx.onChange({ ...a, gaps: a.gaps.slice() });
      },
    });
    inputs.push(input);
    return input;
  });
  const py = h('div', { class: 'tq-py', hidden: true }, ex.pinyin || '');
  const start = h('div', { class: 'tq-start', hidden: true });
  const exHost = h('div', { class: 'tq-exhost' });
  const el = h('div', { class: 'tq tq-gaps' }, label('One box is one character'), h('div', { class: 'tq-sentence' }, sentence), py, q.prompt && q.prompt.en ? h('div', { class: 'tq-en' }, q.prompt.en) : null, start, exHost);
  return {
    el,
    answer: () => ({ ...a, gaps: inputs.map((x) => x.value) }),
    hint(kind) {
      if (kind === 'pinyin') py.hidden = false;
      if (kind === 'start') {
        start.hidden = false;
        start.replaceChildren('The first gap starts with ', zh(firstChars(q)));
      }
    },
    reveal() {
      this.lock();
      inputs.forEach((x, i) => {
        const ok = normalizeZh(x.value) === normalizeZh(q.answers[i]);
        x.classList.add(ok ? 'right' : 'wrong');
      });
      exHost.replaceChildren(h('div', { class: 'tq-right' }, h('div', { class: 'tq-right-label' }, 'Right answer'), h('div', { class: 'tq-right-zh' }, zh(q.full))), explainBlock(q) || '');
    },
    lock() {
      inputs.forEach((x) => (x.readOnly = true));
      el.classList.add('locked');
    },
    focus: () => inputs[0] && inputs[0].focus(),
    destroy() {},
  };
}

function renderFix(q, ctx) {
  const a = { ...(ctx.answer || {}) };
  const ex = q.explain || {};
  const rightBtn = h('button', { type: 'button', class: 'tq-option tq-isright', onClick: () => setRight(!a.right) }, icon('check'), 'This sentence is right');
  const { field, input } = zhField(a.text, () => {
    a.text = input.value;
    if (a.text.trim()) a.right = false;
    paint();
    ctx.onChange({ ...a });
  }, { placeholder: 'Or write it without the mistake' });
  const py = h('div', { class: 'tq-py', hidden: true }, ex.pinyin || '');
  const start = h('div', { class: 'tq-start', hidden: true });
  const exHost = h('div', { class: 'tq-exhost' });
  const el = h('div', { class: 'tq tq-fix' }, label('Right, or one mistake?'), typedPrompt(q), rightBtn, field, py, start, exHost);
  let locked = false;
  const paint = () => rightBtn.classList.toggle('selected', a.right === true);
  function setRight(v) {
    if (locked) return;
    a.right = v;
    if (v && input) {
      input.value = '';
      a.text = '';
    }
    paint();
    ctx.onChange({ ...a });
  }
  paint();
  return {
    el,
    answer: () => ({ ...a, text: input ? input.value : a.text }),
    hint(kind) {
      if (kind === 'pinyin') py.hidden = false;
      if (kind === 'start') {
        start.hidden = false;
        start.replaceChildren('The right sentence starts with ', zh(firstChars(q)));
      }
    },
    reveal() {
      this.lock();
      const m = markQuestion(q, this.answer());
      el.classList.add(m.status === 'right' ? 'is-right' : m.status === 'part' ? 'is-part' : 'is-wrong');
      exHost.replaceChildren(
        h('div', { class: 'tq-right' }, h('div', { class: 'tq-right-label' }, q.right ? 'This sentence was right' : 'Without the mistake'), (q.answers || []).map((x) => h('div', { class: 'tq-right-zh' }, zh(x)))),
        explainBlock(q) || '',
      );
    },
    lock() {
      locked = true;
      if (input) input.readOnly = true;
      el.classList.add('locked');
    },
    destroy() {},
  };
}

function renderSum(q, ctx) {
  const a = { ...(ctx.answer || {}) };
  const ex = q.explain || {};
  const sumRow = h(
    'div',
    { class: 'tq-sum' },
    q.parts.map((p, i) => [
      i ? h('span', { class: 'tq-plus' }, '+') : null,
      h('span', { class: 'tq-part' }, zh(p.ch, 'tq-part-ch'), h('span', { class: 'tq-part-py' }, p.pinyin), h('span', { class: 'tq-part-en' }, p.en)),
    ]),
    h('span', { class: 'tq-plus' }, '='),
    h('span', { class: 'tq-part' }, h('span', { class: 'tq-part-ch q' }, '?'), h('span', { class: 'tq-part-en' }, q.prompt.en)),
  );
  const py = h('div', { class: 'tq-py', hidden: true }, ex.pinyin || '');
  const boxes = strokeBoxes(q.answer, ctx, ctx.answer, (chars) => {
    a.chars = chars;
    ctx.onChange({ ...a });
  });
  const options = [...q.parts.map((p) => p.ch), '–'];
  const chips = options.map((ch) => h('button', { type: 'button', class: 'tq-chip', dataset: { v: ch }, onClick: () => pick(ch) }, ch === '–' ? '– none' : zh(ch)));
  const exHost = h('div', { class: 'tq-exhost' });
  const el = h('div', { class: 'tq tq-sumq' }, label('Write the character'), sumRow, py, boxes.el, h('div', { class: 'tq-ask' }, 'Which part gives its sound?'), h('div', { class: 'tq-chips' }, chips), exHost);
  let locked = false;
  const paint = () => chips.forEach((c) => c.classList.toggle('selected', c.dataset.v === a.sound));
  function pick(v) {
    if (locked) return;
    a.sound = v;
    paint();
    ctx.onChange({ ...a });
  }
  paint();
  return {
    el,
    answer: () => ({ ...a, chars: boxes.results() }),
    hint(kind) {
      if (kind === 'pinyin') py.hidden = false;
      if (kind === 'outline') boxes.showOutline();
    },
    reveal() {
      this.lock();
      boxes.reveal();
      py.hidden = false;
      chips.forEach((c) => {
        c.classList.toggle('right', c.dataset.v === q.sound);
        c.classList.toggle('wrong', c.dataset.v === a.sound && a.sound !== q.sound);
      });
      exHost.replaceChildren(h('div', { class: 'tq-explain' }, h('div', { class: 'tq-ex-zh' }, zh(q.answer), ' ', ex.pinyin || '', ' ', ex.en || ''), ex.note ? h('div', { class: 'tq-ex-note' }, ex.note) : null));
    },
    lock() {
      locked = true;
      boxes.lock();
      el.classList.add('locked');
    },
    destroy: () => boxes.destroy(),
  };
}

// Your own sentences (Set 3) and the writing tasks (Sets 1 and 2): typed or written on paper,
// then marked by the learner with the model answer and the scoring rule in view.
function renderOwn(q, ctx) {
  const a = { ...(ctx.answer || {}) };
  const isFree = q.kind === 'free';
  const area = textArea({
    value: a.text || '',
    rows: isFree ? 8 : 3,
    placeholder: isFree ? 'Type it in Chinese here, or write it on paper and type a word or two' : 'Type your sentence in Chinese',
    onInput: (v) => {
      a.text = typeof v === 'string' ? v : area.value;
      ctx.onChange({ ...a });
    },
  });
  const input = area.tagName === 'TEXTAREA' ? area : area.querySelector('textarea');
  if (input) input.setAttribute('lang', 'zh-CN');
  const exHost = h('div', { class: 'tq-exhost' });
  const head = isFree
    ? [
        label(q.section && q.section.name),
        h('div', { class: 'tq-task' }, q.task),
        q.lines && q.lines.length ? h('ul', { class: 'tq-lines' }, q.lines.map((l) => h('li', null, l))) : null,
        q.useful ? h('div', { class: 'tq-useful' }, 'Useful words: ', q.useful) : null,
        q.rubric ? h('div', { class: 'tq-rubric' }, q.rubric) : null,
      ]
    : [label('Your own sentence'), typedPrompt(q), q.rubric ? h('div', { class: 'tq-rubric' }, q.rubric) : null];
  const el = h('div', { class: ['tq', isFree ? 'tq-free' : 'tq-own'] }, head, area, exHost);
  return {
    el,
    answer: () => ({ ...a, text: input ? input.value : a.text }),
    hint() {},
    reveal() {
      this.lock();
      const model = isFree ? q.model : { zh: q.answers || [], pinyin: (q.explain || {}).pinyin, en: '' };
      exHost.replaceChildren(
        h(
          'div',
          { class: 'tq-right' },
          h('div', { class: 'tq-right-label' }, isFree ? 'One possible answer: yours will be different' : 'An example: yours will be different'),
          (model.zh || []).map((x) => h('div', { class: 'tq-right-zh' }, zh(x))),
          model.pinyin ? h('div', { class: 'tq-ex-py' }, model.pinyin) : null,
          model.en ? h('div', { class: 'tq-ex-en' }, model.en) : null,
        ),
      );
    },
    lock() {
      if (input) input.readOnly = true;
      el.classList.add('locked');
    },
    destroy() {},
  };
}

const RENDERERS = { choice: renderChoice, truefalse: renderTrueFalse, write: renderWrite, type: renderType, gaps: renderGaps, fix: renderFix, sum: renderSum, own: renderOwn, free: renderOwn };

export function renderQuestion(q, ctx) {
  const r = RENDERERS[q.kind];
  if (!r) return { el: h('div', { class: 'tq' }, `This kind of question (${q.kind}) is not supported.`), answer: () => ({}), hint() {}, reveal() {}, lock() {}, destroy() {} };
  return r(q, ctx);
}

// Buttons to give a mark from 0 to the question's points (in halves for 1-point questions).
export function markButtons(q, current, onSet) {
  const max = Number(q.points) || 0;
  const step = max <= 2 ? 0.5 : 1;
  const values = [];
  for (let v = 0; v <= max + 1e-9; v += step) values.push(Math.round(v * 2) / 2);
  const btns = values.map((v) =>
    h('button', { type: 'button', class: ['tq-mark', current === v && 'selected'], onClick: () => onSet(v) }, formatPoints(v)),
  );
  return h('div', { class: 'tq-marks' }, btns);
}
