// A picture from a picture pack, on the app's own background. Two looks (Settings → Picture
// look): "sticker", the cut-out with its white edge and a soft shadow that follows its shape
// (lighter in light mode, deeper in dark mode), and "plain", the picture as it is on a flat
// panel, with no shadow. The white edge is part of the picture (Picture for Learning draws it),
// so "plain" cannot take it off. A picture is never stretched past its own size.
import { h } from './dom.js';
import * as store from '../data/store.js';
import { pictureOf, pictureUrl, pictureUrlNow } from '../data/packs.js';

export const lookClass = () => (store.settings().pictureLook === 'plain' ? 'pic-plain' : 'pic-sticker');

// -> an element (empty until the picture is read), or null when the entry has no picture.
// size: 'thumb' | 'tile' | 'card' | 'hero' (see pictures.css). `ref`: a picture ref instead of an entry.
export function pictureEl(entryOrRef, { size = 'tile', className = '', ref = null } = {}) {
  const pic = ref || pictureOf(entryOrRef);
  if (!pic) return null;
  const img = h('img', { class: 'pic-img', alt: '', draggable: 'false', decoding: 'async' });
  if (pic.width && pic.height) {
    img.width = pic.width;
    img.height = pic.height;
  }
  const el = h('span', { class: ['pic', `pic-${size}`, lookClass(), className], 'aria-hidden': 'true' }, img);
  const now = pic.url || pictureUrlNow(pic);
  if (now) {
    img.src = now;
    el.classList.add('pic-ready');
  } else {
    el.classList.add('pic-loading');
    pictureUrl(pic).then((url) => {
      el.classList.remove('pic-loading');
      if (!url) {
        el.classList.add('pic-missing');
        return;
      }
      img.addEventListener('load', () => el.classList.add('pic-ready'), { once: true });
      img.src = url;
    });
  }
  return el;
}
