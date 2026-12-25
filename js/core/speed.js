// The stroke speed (pure, tested): one setting for every place the app writes strokes, with nine
// levels. 1 = the pace of the owner's reference video, about 1 s for a stroke of middle length.
//
// Two engines draw strokes:
// - the stroke player (js/ui/glyph.js): the level divides its times (the stroke, the dot's fade);
// - Hanzi Writer (Write it, the writing mode, tests): its own "speed 1" is about three times
//   faster than ours, so the level is converted (hanziWriterTiming) to give about the same
//   seconds per stroke. Hanzi Writer's pen moves at an even pace: it cannot ease in and out.

export const STROKE_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
export const DEFAULT_STROKE_SPEED = 1;

// The Passages tab's five speeds before the shared setting (setting passageSpeed, until
// December 2026): a saved pick carries over.
export const OLD_PASSAGE_SPEEDS = { slowest: 0.25, slow: 0.5, normal: 1, quick: 1.5, fast: 2 };

// A saved value -> one of the nine levels (the nearest; an old Passages key; else 1).
export function strokeLevel(value) {
  if (typeof value === 'string' && value in OLD_PASSAGE_SPEEDS) return OLD_PASSAGE_SPEEDS[value];
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) return DEFAULT_STROKE_SPEED;
  let best = STROKE_LEVELS[0];
  for (const level of STROKE_LEVELS) if (Math.abs(level - v) < Math.abs(best - v)) best = level;
  return best;
}

// One level slower (dir -1) or faster (dir +1), stopping at the ends.
export function stepLevel(value, dir) {
  const i = STROKE_LEVELS.indexOf(strokeLevel(value));
  return STROKE_LEVELS[Math.min(STROKE_LEVELS.length - 1, Math.max(0, i + Math.sign(dir)))];
}

export const speedLabel = (value) => `${strokeLevel(value)}×`;

// Seconds a stroke of `len` data units takes at a level (the stroke player's timing:
// strokeMs in js/ui/glyph.js, 240 + 1.8 × len ms at 1×).
export const strokeSeconds = (len, level) => (240 + 1.8 * len) / 1000 / strokeLevel(level);

// Hanzi Writer draws a stroke in (len + 600) / (3 × speed) ms. For a stroke of middle length
// (420 units) the stroke player takes 996 ms at 1×, so Hanzi Writer needs speed 0.34 to match;
// for a long one (750 units) 0.28. HW_PER_LEVEL is between the two.
export const HW_PER_LEVEL = 0.32;
const HW_DELAY_AT_1 = 300; // ms between two strokes at 1× (the stroke player pauses 120 ms)
const HINT_FACTOR = 2; // a hint is a reminder: it flashes twice as fast as the answer is drawn

// Hanzi Writer's options for a level: how fast the answer is drawn, the pause between strokes,
// and how fast a hint flashes.
export function hanziWriterTiming(value) {
  const level = strokeLevel(value);
  return {
    strokeAnimationSpeed: HW_PER_LEVEL * level,
    delayBetweenStrokes: Math.round(HW_DELAY_AT_1 / level),
    strokeHighlightSpeed: HW_PER_LEVEL * level * HINT_FACTOR,
  };
}
