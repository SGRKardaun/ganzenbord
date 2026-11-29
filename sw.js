// Minimale service worker: maakt het mogelijk de site als app te installeren.
// Er wordt bewust niets gecachet, zodat je altijd de nieuwste versie krijgt.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
