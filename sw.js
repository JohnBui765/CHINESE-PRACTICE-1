// Offline support. The PRECACHE list and VERSION are rewritten by `node tools/update-sw.mjs`:
// run it after changing any app file, so installed apps pick up the new version.
//
// All my web apps share one origin (johnbui765.github.io), so they share Cache Storage. Every
// cache of this app is named "chinese-practice-1-<VERSION>", it is opened by name (never
// caches.match(), which searches every app's caches), and on activate only caches that start
// with "chinese-practice-1-" are deleted. Other apps' caches are never touched.
const VERSION = 'fdeca81a7b';
const PRECACHE = [
  './',
  'css/app.css',
  'css/screens/basics.css',
  'css/screens/families.css',
  'css/screens/hanzi.css',
  'css/screens/lists.css',
  'css/screens/mode-cloze.css',
  'css/screens/mode-flashcard.css',
  'css/screens/passages.css',
  'css/screens/pictures.css',
  'css/screens/practice.css',
  'css/screens/settings.css',
  'css/screens/tests.css',
  'css/screens/today.css',
  'data/basics/lessons.json',
  'data/basics/strokes.json',
  'data/common3500.txt',
  'data/extra-stroke-chars.txt',
  'data/font-chars.txt',
  'data/hsk/hsk1.txt',
  'data/hsk/hsk2.txt',
  'data/hsk/hsk3.txt',
  'data/hsk/hsk4.txt',
  'data/hsk/hsk5.txt',
  'data/hsk/hsk6.txt',
  'data/parts/parts.json',
  'data/parts/radicals.txt',
  'data/stroke-chars.txt',
  'data/strokes/4e.json',
  'data/strokes/4f.json',
  'data/strokes/50.json',
  'data/strokes/51.json',
  'data/strokes/52.json',
  'data/strokes/53.json',
  'data/strokes/54.json',
  'data/strokes/55.json',
  'data/strokes/56.json',
  'data/strokes/57.json',
  'data/strokes/58.json',
  'data/strokes/59.json',
  'data/strokes/5a.json',
  'data/strokes/5b.json',
  'data/strokes/5c.json',
  'data/strokes/5d.json',
  'data/strokes/5e.json',
  'data/strokes/5f.json',
  'data/strokes/60.json',
  'data/strokes/61.json',
  'data/strokes/62.json',
  'data/strokes/63.json',
  'data/strokes/64.json',
  'data/strokes/65.json',
  'data/strokes/66.json',
  'data/strokes/67.json',
  'data/strokes/68.json',
  'data/strokes/69.json',
  'data/strokes/6a.json',
  'data/strokes/6b.json',
  'data/strokes/6c.json',
  'data/strokes/6d.json',
  'data/strokes/6e.json',
  'data/strokes/6f.json',
  'data/strokes/70.json',
  'data/strokes/71.json',
  'data/strokes/72.json',
  'data/strokes/73.json',
  'data/strokes/74.json',
  'data/strokes/75.json',
  'data/strokes/76.json',
  'data/strokes/77.json',
  'data/strokes/78.json',
  'data/strokes/79.json',
  'data/strokes/7a.json',
  'data/strokes/7b.json',
  'data/strokes/7c.json',
  'data/strokes/7d.json',
  'data/strokes/7e.json',
  'data/strokes/7f.json',
  'data/strokes/80.json',
  'data/strokes/81.json',
  'data/strokes/82.json',
  'data/strokes/83.json',
  'data/strokes/84.json',
  'data/strokes/85.json',
  'data/strokes/86.json',
  'data/strokes/87.json',
  'data/strokes/88.json',
  'data/strokes/89.json',
  'data/strokes/8a.json',
  'data/strokes/8b.json',
  'data/strokes/8c.json',
  'data/strokes/8d.json',
  'data/strokes/8e.json',
  'data/strokes/8f.json',
  'data/strokes/90.json',
  'data/strokes/91.json',
  'data/strokes/92.json',
  'data/strokes/94.json',
  'data/strokes/95.json',
  'data/strokes/96.json',
  'data/strokes/97.json',
  'data/strokes/98.json',
  'data/strokes/99.json',
  'data/strokes/9a.json',
  'data/strokes/9b.json',
  'data/strokes/9c.json',
  'data/strokes/9e.json',
  'data/strokes/9f.json',
  'data/strokes/forms.json',
  'fonts/noto-sans-sc.ttf',
  'fonts/ukai-cn.ttf',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'icons/maskable-512.png',
  'index.html',
  'js/app.js',
  'js/core/basics.js',
  'js/core/choose.js',
  'js/core/drill.js',
  'js/core/extract.js',
  'js/core/gaozhi.js',
  'js/core/gaps.js',
  'js/core/grid/extract.js',
  'js/core/grid/layout.js',
  'js/core/grid/parts-of-speech.js',
  'js/core/grid/passage.js',
  'js/core/grid/pinyin.js',
  'js/core/hsk.js',
  'js/core/listedit.js',
  'js/core/lists.js',
  'js/core/match.js',
  'js/core/packs.js',
  'js/core/parts.js',
  'js/core/pinyin.js',
  'js/core/pinyincheck.js',
  'js/core/pos.js',
  'js/core/postags.js',
  'js/core/speed.js',
  'js/core/srs.js',
  'js/core/strokes.js',
  'js/core/tests.js',
  'js/core/text.js',
  'js/core/util.js',
  'js/core/wordcards.js',
  'js/core/zip.js',
  'js/data/chars.js',
  'js/data/db.js',
  'js/data/hsk.js',
  'js/data/packs.js',
  'js/data/parts.js',
  'js/data/sample.js',
  'js/data/store.js',
  'js/data/strokes.js',
  'js/data/vocab.js',
  'js/screens/basics-lesson.js',
  'js/screens/basics-quiz.js',
  'js/screens/basics.js',
  'js/screens/families.js',
  'js/screens/family.js',
  'js/screens/import.js',
  'js/screens/index.js',
  'js/screens/list-detail.js',
  'js/screens/lists.js',
  'js/screens/pack-import.js',
  'js/screens/passage-import.js',
  'js/screens/passage.js',
  'js/screens/passages.js',
  'js/screens/practice/choose.js',
  'js/screens/practice/cloze.js',
  'js/screens/practice/listen.js',
  'js/screens/practice/match.js',
  'js/screens/practice/pic-card.js',
  'js/screens/practice/pic-choose.js',
  'js/screens/practice/pinyin.js',
  'js/screens/practice/practice.js',
  'js/screens/practice/recall.js',
  'js/screens/practice/results.js',
  'js/screens/practice/session.js',
  'js/screens/practice/write.js',
  'js/screens/settings.js',
  'js/screens/test-results.js',
  'js/screens/test-run.js',
  'js/screens/test.js',
  'js/screens/tests.js',
  'js/screens/today.js',
  'js/ui/basics.js',
  'js/ui/clipboard.js',
  'js/ui/components.js',
  'js/ui/dom.js',
  'js/ui/drill.js',
  'js/ui/family.js',
  'js/ui/files.js',
  'js/ui/gaozhi.js',
  'js/ui/glyph.js',
  'js/ui/icons.js',
  'js/ui/kai-font.js',
  'js/ui/picture.js',
  'js/ui/pos.js',
  'js/ui/router.js',
  'js/ui/speech.js',
  'js/ui/speed.js',
  'js/ui/strokes.js',
  'js/ui/testq.js',
  'js/ui/viewport.js',
  'js/ui/word.js',
  'js/ui/wordcards.js',
  'manifest.webmanifest',
  'prompts/examples.txt',
  'prompts/parts-of-speech.txt',
  'prompts/pinyin-meaning.txt',
  'prompts/sentences.txt',
  'prompts/tests.txt',
  'prompts/worksheet.txt',
  'vendor/hanzi-writer.esm.js',
];

const PREFIX = 'chinese-practice-1-';
const CACHE = `${PREFIX}${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

// The page offers "Update" when a new version is waiting; tapping it sends this message.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// The same response without the "redirected" mark.
async function plainCopy(response) {
  const body = await response.blob();
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // App navigations always get the cached shell (works offline). Some hosts answer index.html
  // with a redirect to ./, and a browser refuses to show a page from a redirected response, so
  // ./ is tried first and a redirected copy is turned into a plain one.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const cached = (await cache.match('./')) || (await cache.match('index.html'));
        if (cached && cached.redirected) return plainCopy(cached);
        if (cached) return cached;
        return fetch(request);
      })(),
    );
    return;
  }

  // Static files: cache first, then network (and remember the response).
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') cache.put(request, response.clone());
        return response;
      } catch (err) {
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })(),
  );
});
