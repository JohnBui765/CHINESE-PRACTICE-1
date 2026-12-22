// The handwriting font switch (js/ui/kai-font.js): KaiTi when the device has it, else the backup,
// and a status that says which one is in use. The browser parts (FontFace, document) are stand-ins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

function fakeBrowser(hasKaiTi) {
  const props = {};
  const added = [];
  globalThis.document = {
    documentElement: { style: { setProperty: (k, v) => { props[k] = v; } } },
    fonts: { add: (face) => added.push(face) },
  };
  globalThis.FontFace = class {
    constructor(family, source) { this.family = family; this.source = source; }
    async load() {
      if (!hasKaiTi) throw new Error('not found');
      return this;
    }
  };
  return { props, added };
}

test('KaiTi on this device (Windows): it is used, by name, and nothing is copied', async () => {
  const { props, added } = fakeBrowser(true);
  const { applyKaiFont, fontStatus } = await import(`../../js/ui/kai-font.js?win`);
  const status = await applyKaiFont('kaiti');
  assert.equal(status.using, 'kaiti');
  assert.match(props['--kai-family'], /^'CP KaiTi', 'Hanzi Kai'/);
  assert.match(added[0].source, /local\('KaiTi'\)/);
  assert.equal(fontStatus().text, 'Using KaiTi from this computer.');
  const backup = await applyKaiFont('ukai');
  assert.equal(backup.using, 'ukai');
  assert.equal(props['--kai-family'], "'Hanzi Kai', serif");
});

test('no KaiTi (iPhone): the backup, with a note that says why', async () => {
  const { props } = fakeBrowser(false);
  const { applyKaiFont } = await import(`../../js/ui/kai-font.js?iphone`);
  const status = await applyKaiFont('kaiti');
  assert.equal(status.choice, 'kaiti');
  assert.equal(status.using, 'ukai');
  assert.match(status.text, /not on this device/);
  assert.match(status.text, /眞 for 真/);
  assert.equal(props['--kai-family'], "'Hanzi Kai', serif");
});

test('every handwriting text uses the switch (.kai reads --kai-family); KaiTi is not shipped', async () => {
  const css = await readFile(new URL('../../css/screens/hanzi.css', import.meta.url), 'utf8');
  assert.match(css, /\.kai \{\s*font-family: var\(--kai-family\);/);
  const sw = await readFile(new URL('../../sw.js', import.meta.url), 'utf8');
  assert.ok(!/kaiti|simkai/i.test(sw.replace(/ukai/gi, '')), 'no KaiTi file in the app');
});
