// Served as /sw.js on the old fretwork-pi.vercel.app domain only (see
// vercel.json). Apps installed from that domain keep running their cached
// build: their service worker answers every launch from cache, so the
// redirect to fretwork.reyna.studio never fires, and its update check can't
// follow a redirect either. This worker replaces the old one, clears its
// caches, unregisters itself and reloads open windows, so the next load
// reaches the network and gets redirected.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      const windows = await self.clients.matchAll({ type: 'window' });
      windows.forEach((w) => w.navigate(w.url));
    })(),
  );
});
