// The stroke speed control: "Strokes  –  0.75×  +", the same on every screen that writes
// strokes (word page, Passages panel, family page, Write it, the writing mode). Every control
// changes the one setting `strokeSpeed` (levels in js/core/speed.js), so a change on one screen
// is the speed everywhere, and all the controls on the screen show the new value.
import { h } from './dom.js';
import { icon } from './icons.js';
import * as store from '../data/store.js';
import { STROKE_LEVELS, strokeLevel, stepLevel, speedLabel } from '../core/speed.js';

// The speed now (one of the nine levels). Glyphs take this function as their `speed`, so a
// change applies from the next stroke without being told.
export const strokeSpeed = () => strokeLevel(store.settings().strokeSpeed);

export function setStrokeSpeed(value) {
  const level = strokeLevel(value);
  if (level !== strokeSpeed()) store.setSetting('strokeSpeed', level);
}

// label: the words before the buttons. onChange(level): after the setting changed (from this
// control or another one).
export function speedControl({ label = 'Strokes', onChange } = {}) {
  const value = h('span', { class: 'spd-value', 'aria-live': 'polite' });
  const minus = h('button', { type: 'button', class: 'spd-btn', 'aria-label': 'Slower strokes', onClick: () => setStrokeSpeed(stepLevel(strokeSpeed(), -1)) }, icon('minus', { size: 18 }));
  const plus = h('button', { type: 'button', class: 'spd-btn', 'aria-label': 'Faster strokes', onClick: () => setStrokeSpeed(stepLevel(strokeSpeed(), 1)) }, icon('plus', { size: 18 }));
  const el = h('div', { class: 'spd', role: 'group', 'aria-label': 'Stroke speed' }, h('span', { class: 'spd-label' }, label), minus, value, plus);

  function show() {
    const level = strokeSpeed();
    value.textContent = speedLabel(level);
    minus.disabled = level === STROKE_LEVELS[0];
    plus.disabled = level === STROKE_LEVELS[STROKE_LEVELS.length - 1];
  }
  show();
  // Follow the setting while on the page; stop listening once the control has left it.
  let seen = false;
  const off = store.onChange((d) => {
    if (el.isConnected) seen = true;
    else if (seen) return off();
    if (d.store === 'settings' && d.key === 'strokeSpeed') {
      show();
      onChange && onChange(strokeSpeed());
    } else if (d.store === 'all') show();
  });
  return el;
}
