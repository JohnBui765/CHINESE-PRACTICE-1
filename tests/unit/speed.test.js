// The shared stroke speed: its nine levels, the old Passages speeds carried over, the conversion
// for Hanzi Writer, and the setting itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { STROKE_LEVELS, DEFAULT_STROKE_SPEED, OLD_PASSAGE_SPEEDS, strokeLevel, stepLevel, speedLabel, strokeSeconds, hanziWriterTiming, HW_PER_LEVEL } from '../../js/core/speed.js';
import { strokeMs } from '../../js/ui/glyph.js';
import * as store from '../../js/data/store.js';
import * as db from '../../js/data/db.js';

test('nine levels, slowest to fastest, with the five Passages speeds among them', () => {
  assert.deepEqual(STROKE_LEVELS, [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3]);
  assert.equal(DEFAULT_STROKE_SPEED, 1);
  for (const v of Object.values(OLD_PASSAGE_SPEEDS)) assert.ok(STROKE_LEVELS.includes(v));
  assert.deepEqual(STROKE_LEVELS.map(speedLabel), ['0.25×', '0.5×', '0.75×', '1×', '1.25×', '1.5×', '2×', '2.5×', '3×']);
});

test('a saved value becomes a level: the nearest one, an old Passages key, else 1×', () => {
  assert.equal(strokeLevel(0.75), 0.75);
  assert.equal(strokeLevel('slowest'), 0.25);
  assert.equal(strokeLevel('quick'), 1.5);
  assert.equal(strokeLevel('fast'), 2);
  assert.equal(strokeLevel(0.8), 0.75);
  assert.equal(strokeLevel(9), 3);
  assert.equal(strokeLevel(0.1), 0.25);
  for (const bad of [undefined, null, '', 'zoom', 0, -1, NaN]) assert.equal(strokeLevel(bad), 1);
});

test('– and + move one level and stop at the ends', () => {
  assert.equal(stepLevel(1, 1), 1.25);
  assert.equal(stepLevel(1, -1), 0.75);
  assert.equal(stepLevel(0.25, -1), 0.25);
  assert.equal(stepLevel(3, 1), 3);
  // From the slowest to the fastest takes eight taps.
  let v = 0.25;
  for (let i = 0; i < 8; i++) v = stepLevel(v, 1);
  assert.equal(v, 3);
});

test('the seconds per stroke are the stroke player\'s own (about 1 s for a middle stroke at 1×)', () => {
  assert.equal(strokeSeconds(420, 1), strokeMs(420) / 1000);
  assert.ok(Math.abs(strokeSeconds(420, 1) - 1) < 0.01);
  assert.ok(Math.abs(strokeSeconds(420, 0.25) - 4) < 0.02);
  assert.ok(Math.abs(strokeSeconds(420, 3) - 0.33) < 0.01);
});

test('Hanzi Writer at a level takes about as long per stroke as the stroke player', () => {
  // Hanzi Writer 3.7.3: a stroke takes (len + 600) / (3 × speed) ms.
  const hwSeconds = (len, speed) => (len + 600) / (3 * speed) / 1000;
  for (const level of STROKE_LEVELS) {
    const t = hanziWriterTiming(level);
    for (const len of [300, 420, 750]) {
      const ratio = hwSeconds(len, t.strokeAnimationSpeed) / strokeSeconds(len, level);
      assert.ok(ratio > 0.8 && ratio < 1.25, `level ${level}, ${len} units: ${ratio.toFixed(2)}`);
    }
    // A hint flashes twice as fast as the answer is drawn; slower levels pause longer.
    assert.equal(t.strokeHighlightSpeed, 2 * t.strokeAnimationSpeed);
    assert.equal(t.delayBetweenStrokes, Math.round(300 / level));
  }
  assert.equal(hanziWriterTiming(1).strokeAnimationSpeed, HW_PER_LEVEL);
  assert.deepEqual(hanziWriterTiming('nonsense'), hanziWriterTiming(1));
});

test('Hanzi Writer reads its speeds from its options each time it draws (so a lent writer can be retimed)', async () => {
  const src = await readFile(new URL('../../vendor/hanzi-writer.esm.js', import.meta.url), 'utf8');
  assert.match(src, /this\._options\.strokeAnimationSpeed, this\._options\.delayBetweenStrokes\)/);
  assert.match(src, /this\._options\.strokeHighlightSpeed\)/);
  assert.match(src, /strokeHighlightSpeed\s*\}\s*=\s*this\._options;/);
  const strokes = await readFile(new URL('../../js/ui/strokes.js', import.meta.url), 'utf8');
  assert.match(strokes, /writer\._options = \{ \.\.\.writer\._options, \.\.\.hanziWriterTiming\(strokeSpeed\(\)\) \}/);
});

test('the shared setting: 1× at first; an old Passages pick carries over until a new one is saved', async () => {
  await store.openDatabase();
  await store.loadSettings();
  assert.equal(store.settings().strokeSpeed, 1);
  assert.equal('passageSpeed' in store.DEFAULT_SETTINGS, false);
  await db.put('settings', { key: 'passageSpeed', value: 'slow' });
  await store.loadSettings();
  assert.equal(store.settings().strokeSpeed, 0.5);
  await store.setSetting('strokeSpeed', 2.5);
  await store.loadSettings();
  assert.equal(store.settings().strokeSpeed, 2.5);
  // A backup made before the shared setting (it has passageSpeed) restores that pick on a
  // device without a stroke speed of its own (a restore adds settings to the ones here).
  const backup = await store.exportAll();
  await db.del('settings', 'strokeSpeed');
  delete backup.settings.strokeSpeed;
  backup.settings.passageSpeed = 'quick';
  await store.importAll(backup, { mode: 'replace' });
  assert.equal(store.settings().strokeSpeed, 1.5);
});
