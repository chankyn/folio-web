'use strict';

// Solo almacenamos el código de Folio. Los documentos nunca salen de IndexedDB.
importScripts('./release.js');
const CACHE_NAME = 'folio-web-assets-v' + FOLIO_RELEASE;
const PREVIOUS_CACHE_PREFIXES = ['folio-web-static-', 'folio-web-assets-'];
const APP_FILES = [
  './', './index.html', './style.css', './i18n.js',
  './app.js', './document-catalog.js', './exam-planner.js',
  './import.js', './latex.js', './math.js', './lists.js', './pages.js', './word-export.js',
  './release.js', './browser-store.js', './browser-import.js', './web-init.js', './updates.js',
  './folio-icon.png', './manifest.webmanifest',
  './vendor/jszip.min.js', './pdf-style.mjs',
  './vendor/pdfjs/pdf.min.mjs', './vendor/pdfjs/pdf.worker.min.mjs',
  './wasm/wasm_exec.js', './wasm/import-worker.js', './wasm/folio-import.wasm'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_FILES.map(path => new Request(path, { cache: 'reload' })));
    // On first install the browser activates automatically. Subsequent
    // releases wait for consent or for all old clients to close.
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'FOLIO_VERSION')
    event.source?.postMessage({ type: 'FOLIO_VERSION', version: FOLIO_RELEASE });
  if (event.data?.type === 'FOLIO_ACTIVATE')
    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter(name => name !== CACHE_NAME
        && PREVIOUS_CACHE_PREFIXES.some(prefix => name.startsWith(prefix)))
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Read only from this worker's cache. A waiting release may already
  // have a complete cache, but its HTML and scripts must switch together.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const page = request.mode === 'navigate' &&
      [self.registration.scope, new URL('index.html', self.registration.scope).href].includes(url.origin + url.pathname);
    return (await cache.match(page ? './index.html' : request)) || fetch(request);
  })());
});
