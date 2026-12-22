// The stroke player's pen (js/ui/glyph.js): the pace measured on the owner's reference video
// (slow, fast, slow on every stroke; about 1 s for a short stroke, 1.6 s for a long one) and the
// point the green dot is at along a stroke's centre line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pace, strokeMs, pointAt, lengthOf } from '../../js/ui/glyph.js';

test('pace: starts slowly, fastest in the middle, slows to a stop', () => {
  assert.equal(pace(0), 0);
  assert.equal(pace(1), 1);
  assert.ok(Math.abs(pace(0.5) - 0.5) < 1e-9);
  const speed = (t) => (pace(t + 0.01) - pace(t)) / 0.01;
  assert.ok(speed(0.02) < speed(0.25) && speed(0.25) < speed(0.49), 'speeds up');
  assert.ok(speed(0.97) < speed(0.75), 'slows down');
  assert.ok(Math.abs(speed(0.1) - speed(0.89)) < 0.01, 'as slow at the end as at the start');
});

test('strokeMs: the video\'s timings (420 units ≈ 1.0 s, 750 units ≈ 1.6 s)', () => {
  assert.ok(Math.abs(strokeMs(420) - 1000) < 60);
  assert.ok(Math.abs(strokeMs(750) - 1600) < 60);
});

test('pointAt: the pen tip along a centre line, clamped to its ends', () => {
  const line = [[0, 0], [100, 0], [100, 50]];
  assert.equal(lengthOf(line), 150);
  assert.deepEqual(pointAt(line, 0), [0, 0]);
  assert.deepEqual(pointAt(line, 50), [50, 0]);
  assert.deepEqual(pointAt(line, 125), [100, 25]);
  assert.deepEqual(pointAt(line, 999), [100, 50]);
  assert.deepEqual(pointAt([[5, 5]], 10), [5, 5]);
});
