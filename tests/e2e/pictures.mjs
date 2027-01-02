// Browser check of picture packs in Chromium at iPhone size, light and dark: import a pack
// (the + button on the Lists tab), its list page with the pictures and the five picture
// exercises, each exercise answered once, the word page of a pictured word, and the Plain look.
// Screenshots go to tests/output/pictures-*.png.
// Usage: node tests/e2e/pictures.mjs [pack.zip]   (default: tests/fixtures/mini.pack.zip)
//        CHROMIUM_PATH=... for a Chromium of your own.
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const PORT = 8125;
const PATH = '/CHINESE-PRACTICE-1/';
const BASE = `http://localhost:${PORT}${PATH}`;
const OUT = new URL('../output/', import.meta.url);
const root = new URL('../../', import.meta.url);
const shot = (name) => fileURLToPath(new URL(`pictures-${name}.png`, OUT));
const PACK = process.argv[2] || fileURLToPath(new URL('tests/fixtures/mini.pack.zip', root));

async function waitForServer(url, tries = 50) {
  for (let i = 0; i < tries; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not start');
}

const server = spawn(process.execPath, ['tools/serve.mjs', String(PORT), `--base=${PATH}`], { cwd: root, stdio: 'ignore' });
let browser;
try {
  await waitForServer(BASE);
  await mkdir(OUT, { recursive: true });
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {});
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-GB', colorScheme: scheme });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const idle = () => page.locator('#app:not(.busy)').waitFor({ state: 'attached' });
    const top = () => page.locator('.screen:not(.covered)').last();
    // The entry the card asks about (data-item on the card's root, for this test).
    const currentItem = (sel) => page.locator(sel).last().getAttribute('data-item');

    await page.goto(BASE);
    await idle();
    await page.locator('.tabbar').first().getByText('Lists').click();
    await idle();

    // Import: + → Import picture pack → choose the zip → preview → Add.
    await page.getByRole('button', { name: 'Add a list or a picture pack' }).click();
    await page.locator('.action-sheet').getByRole('button', { name: 'Import picture pack (.zip)' }).click();
    await idle();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose a .zip' }).click();
    await (await chooser).setFiles(PACK);
    await page.locator('.pk-grid .pg-tile').first().waitFor();
    await page.waitForTimeout(400);
    const tiles = await page.locator('.pk-grid .pg-tile').count();
    assert.ok(tiles >= 4, `the preview shows the pictures (${tiles})`);
    assert.equal(await page.locator('.pk-grid .pic-ready').count(), tiles, 'every picture drawn');
    await page.screenshot({ path: shot(`${scheme}-1-import`) });
    const pageText = await page.locator('.pk').innerText();
    assert.ok(!/\b(tiger|panda|mountain|water)\b/i.test(pageText), 'no English on the import screen');
    await page.locator('.nav-action.strong', { hasText: 'Add' }).click();

    // The list page: picture practice, then the grid.
    await page.locator('.pg-modes').waitFor();
    await idle();
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot(`${scheme}-2-list`) });
    await page.locator('.pg-section').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot(`${scheme}-3-grid`) });
    const listText = await top().innerText();
    assert.ok(!/\b(tiger|panda|mountain|water)\b/i.test(listText), 'no English on the list page');

    const openMode = async (label) => {
      await page.locator('.pg-modes').scrollIntoViewIfNeeded();
      await page.locator('.pg-modes').getByText(label, { exact: true }).click();
      await page.locator('.practice-card').first().waitFor();
      await idle();
      await page.waitForTimeout(700);
    };
    const endPractice = async () => {
      await page.getByRole('button', { name: 'End practice' }).click();
      const end = page.getByRole('button', { name: 'End session' });
      await page.waitForTimeout(400);
      if (await end.isVisible().catch(() => false)) {
        await end.click();
        // The answers are saved and the results come up.
        await page.getByRole('button', { name: 'Done' }).waitFor();
        await idle();
        await page.waitForTimeout(300);
        await page.getByRole('button', { name: 'Done' }).click();
      }
      await page.locator('.pg-modes').waitFor();
      await idle();
      await page.waitForTimeout(400);
    };

    // 1. Picture cards: front, then the back.
    await openMode('Picture cards');
    // Half the cards show the picture first, half the characters: go on to a picture-first one.
    for (let i = 0; i < 8 && !(await page.locator('.practice-card:last-child .pc-stage').count()); i++) {
      await page.locator('.practice-footer').getByRole('button', { name: 'Show answer' }).click();
      await page.waitForTimeout(500);
      await page.locator('.practice-footer').getByRole('button', { name: 'Knew it' }).click();
      await page.waitForTimeout(500);
      await page.locator('.practice-footer').getByRole('button', { name: 'Continue' }).click();
      await page.waitForTimeout(800);
    }
    await page.screenshot({ path: shot(`${scheme}-4-card-front`) });
    await page.locator('.practice-footer').getByRole('button', { name: 'Show answer' }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: shot(`${scheme}-5-card-back`) });
    assert.equal(await page.locator('.pc-card.is-flipped').count(), 1);
    await endPractice();

    // 2. Hear it, tap the picture: the right picture.
    await openMode('Hear it, tap the picture');
    await page.screenshot({ path: shot(`${scheme}-6-listen`) });
    await page.locator('.ls-play').click();
    const heard = await currentItem('.ls');
    await page.locator(`.ls-tile[data-id="${heard}"]`).click();
    await page.waitForTimeout(500);
    assert.equal(await page.locator('.ls-tile.right').count(), 1);
    await page.screenshot({ path: shot(`${scheme}-7-listen-answered`) });
    await endPractice();

    // 3. Picture → characters: a wrong tile first (shows both colours).
    await openMode('Picture → characters');
    const shown = await currentItem('.pq');
    await page.screenshot({ path: shot(`${scheme}-8-choose`) });
    await page.locator(`.pq-tile:not([data-id="${shown}"])`).first().click();
    await page.waitForTimeout(500);
    assert.equal(await page.locator('.pq-tile.wrong').count(), 1);
    await page.screenshot({ path: shot(`${scheme}-9-choose-answered`) });
    await endPractice();

    // 4. Match pictures and words: every pair, right.
    await openMode('Match pictures and words');
    await page.screenshot({ path: shot(`${scheme}-10-match`) });
    const ids = await page.locator('.mt-cell.mt-zh').evaluateAll((els) => els.map((e) => e.dataset.id));
    for (const id of ids) {
      await page.locator(`.mt-cell.mt-zh[data-id="${id}"]`).click();
      await page.locator(`.mt-cell.mt-pic[data-id="${id}"]`).click();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(900);
    assert.equal(await page.locator('.mt-cell.matched').count(), ids.length * 2);
    await page.screenshot({ path: shot(`${scheme}-11-match-sorted`) });
    await endPractice();

    // 5. Write it from the picture (the prompt, then Show pinyin).
    await openMode('Write it from the picture');
    await page.screenshot({ path: shot(`${scheme}-12-write`) });
    await page.getByRole('button', { name: 'Show pinyin' }).click();
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.wr-cue:not([hidden])').count(), 1);
    await endPractice();

    // The word page of a pictured word: the picture on top, no English.
    await page.locator('.pg-section .pg-tile').first().scrollIntoViewIfNeeded();
    await page.locator('.pg-section .pg-tile').first().click();
    await page.locator('.wd-pic.pic-ready').waitFor();
    await page.waitForTimeout(1600);
    await page.screenshot({ path: shot(`${scheme}-13-word-page`) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    if (scheme === 'light') {
      // The Plain look (Settings → Picture look), then back to Sticker.
      await page.evaluate(async () => {
        const store = await import(new URL('js/data/store.js', document.baseURI).href);
        await store.setSetting('pictureLook', 'plain');
      });
      await page.waitForTimeout(600);
      await page.locator('.pg-section').scrollIntoViewIfNeeded();
      await page.screenshot({ path: shot('light-14-plain-look') });
      assert.ok((await page.locator('.pg-section .pic-plain').count()) > 0, 'the grid follows the setting');
    }

    // The manifest id and the cache prefix are unchanged.
    const manifest = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
    assert.equal(manifest.id, '/CHINESE-PRACTICE-1/');
    const caches = await page.evaluate(async () => (await window.caches.keys()).filter((k) => !k.startsWith('chinese-practice-1-')));
    assert.deepEqual(caches, [], 'no cache under another name');

    assert.deepEqual(errors, [], `no errors in the console (${scheme})`);
    await context.close();
    console.log(`${scheme}: ok`);
  }
  console.log('picture packs: all checks passed');
} finally {
  if (browser) await browser.close();
  server.kill();
}
