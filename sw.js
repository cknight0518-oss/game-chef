const CACHE_NAME = 'game-chef-v1';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './css/play.css',
  './css/tokens.css',
  './js/ai/privacy.js',
  './js/ai/prompt-builder.js',
  './js/audio/player.js',
  './js/audio/voice-studio.js',
  './js/capabilities.js',
  './js/db.js',
  './js/engine/backup.js',
  './js/engine/checker.js',
  './js/engine/generator.js',
  './js/engine/mastery.js',
  './js/engine/pin.js',
  './js/engine/timer.js',
  './js/engine/walkthrough.js',
  './js/main.js',
  './js/ui/child/boss.js',
  './js/ui/child/count-stage.js',
  './js/ui/child/home.js',
  './js/ui/child/hub.js',
  './js/ui/child/lesson.js',
  './js/ui/child/pick-stage.js',
  './js/ui/child/play.js',
  './js/ui/child/shared.js',
  './js/ui/child/times-up.js',
  './js/ui/parent/create.js',
  './js/ui/parent/home.js',
  './js/ui/parent/pin-gate.js',
  './js/ui/parent/review.js',
  './js/ui/parent/settings.js',
  './js/ui/parent/setup.js',
  './js/ui/parent/voice-studio-ui.js',
  './js/ui/safe-text.js',
  './js/ui/visuals.js',
  './assets/catalog.json',
  './assets/catalog/acorn.svg',
  './assets/catalog/apple.svg',
  './assets/catalog/banana.svg',
  './assets/catalog/bat.svg',
  './assets/catalog/bed.svg',
  './assets/catalog/berry.svg',
  './assets/catalog/bug.svg',
  './assets/catalog/bus.svg',
  './assets/catalog/cat.svg',
  './assets/catalog/cup.svg',
  './assets/catalog/dino.svg',
  './assets/catalog/dog.svg',
  './assets/catalog/egg.svg',
  './assets/catalog/fan.svg',
  './assets/catalog/fern.svg',
  './assets/catalog/fish.svg',
  './assets/catalog/fox.svg',
  './assets/catalog/frog.svg',
  './assets/catalog/hat.svg',
  './assets/catalog/leaf.svg',
  './assets/catalog/map.svg',
  './assets/catalog/monkey.svg',
  './assets/catalog/moon.svg',
  './assets/catalog/mop.svg',
  './assets/catalog/mug.svg',
  './assets/catalog/pig.svg',
  './assets/catalog/rock.svg',
  './assets/catalog/rug.svg',
  './assets/catalog/seal.svg',
  './assets/catalog/snake.svg',
  './assets/catalog/soap.svg',
  './assets/catalog/sock.svg',
  './assets/catalog/star.svg',
  './assets/catalog/sun.svg',
  './assets/catalog/trex.svg',
  './assets/catalog/triceratops.svg',
  './assets/catalog/truck.svg',
  './assets/catalog/volcano.svg',
  './assets/worlds/jungle/bg.svg',
  './assets/worlds/jungle/boss-dino.svg',
  './assets/worlds/jungle/buddy.svg',
  './assets/worlds/jungle/theme.json',
  './assets/audio/phonemes/a.mp3',
  './assets/audio/phonemes/b.mp3',
  './assets/audio/phonemes/c.mp3',
  './assets/audio/phonemes/d.mp3',
  './assets/audio/phonemes/e.mp3',
  './assets/audio/phonemes/f.mp3',
  './assets/audio/phonemes/g.mp3',
  './assets/audio/phonemes/h.mp3',
  './assets/audio/phonemes/i.mp3',
  './assets/audio/phonemes/j.mp3',
  './assets/audio/phonemes/k.mp3',
  './assets/audio/phonemes/l.mp3',
  './assets/audio/phonemes/m.mp3',
  './assets/audio/phonemes/n.mp3',
  './assets/audio/phonemes/o.mp3',
  './assets/audio/phonemes/p.mp3',
  './assets/audio/phonemes/q.mp3',
  './assets/audio/phonemes/r.mp3',
  './assets/audio/phonemes/s.mp3',
  './assets/audio/phonemes/t.mp3',
  './assets/audio/phonemes/u.mp3',
  './assets/audio/phonemes/v.mp3',
  './assets/audio/phonemes/w.mp3',
  './assets/audio/phonemes/x.mp3',
  './assets/audio/phonemes/y.mp3',
  './assets/audio/phonemes/z.mp3',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-192.svg',
  './assets/icons/icon-512.png',
  './assets/icons/icon-512.svg',
  './docs/AI_CONSULTANT_GUIDE.md',
  './docs/cheatsheets/GENERAL.md',
  './docs/cheatsheets/MATH.md',
  './docs/cheatsheets/READING.md',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING' || event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      caches
        .match('./index.html', { ignoreSearch: true })
        .then((cached) => cached || fetch(request)),
    );
    return;
  }

  event.respondWith(
    caches
      .match(request, { ignoreSearch: true })
      .then((cached) => cached || fetch(request)),
  );
});
