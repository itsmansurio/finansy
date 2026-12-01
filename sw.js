// Service worker – «кладовщик» приложения.
// При первом открытии он складывает файлы приложения в память телефона (кэш).
// Дальше приложение открывается из кэша мгновенно и без интернета,
// а свежую версию файлов кладовщик тихо подтягивает в фоне, когда интернет есть.

const CACHE = 'finansy-v1';
const FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png'
];

// Установка: скачать все файлы приложения в кэш
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting())
  );
});

// Включение: сразу начать обслуживать открытую страницу
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

// Сообщить открытому приложению, что на сайте появилась новая версия
async function notifyUpdate() {
  const pages = await self.clients.matchAll({ type: 'window' });
  pages.forEach(page => page.postMessage('update'));
}

// Каждый запрос файла: сначала отдаём из кэша (мгновенно), а в фоне обновляем кэш из сети
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    // Копия старой страницы – чтобы сравнить её с новой и понять, вышло ли обновление
    const oldPage = cached && req.mode === 'navigate' ? cached.clone() : null;

    // Если файл уже есть в кэше, проверку обновления откладываем на полторы секунды –
    // чтобы она не мешала запуску приложения
    const pause = cached ? new Promise(done => setTimeout(done, 1500)) : Promise.resolve();
    const fresh = pause.then(() => fetch(req.url, { cache: 'no-cache' })).then(async res => {
      if (res.ok) {
        const changed = oldPage && (await oldPage.text()) !== (await res.clone().text());
        await cache.put(req, res.clone());
        if (changed) notifyUpdate();
      }
      return res;
    }).catch(() => null);   // нет интернета – не страшно, работаем из кэша

    event.waitUntil(fresh);
    return cached || (await fresh) || Response.error();
  })());
});
