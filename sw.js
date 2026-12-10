/*
 * VoidHop root-scope service-worker retirement.
 *
 * The game now lives under /play/ and registers its own worker there. Older
 * deployments registered Code/sw.js at the project root. Replacing the old
 * root worker with this short-lived worker lets the browser update that
 * registration, then unregisters it so it cannot serve a cached game shell
 * over the new landing page. It deliberately has no fetch handler.
 */
'use strict';

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    await self.registration.unregister();
  })());
});
