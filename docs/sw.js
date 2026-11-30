// Bump this revision when releasing changes to the shell or question banks.
const scope = self.registration.scope;
const prefix = 'open-practice-' + new URL(scope).pathname + '-';
const cacheName = prefix + 'study-2.0-rc2';
const shell = ['index.html','app.js','exam.mjs','bank-editor.mjs','backup.mjs','review.mjs','docx.mjs','question-import.mjs','words.mjs','materials.mjs','start.mjs','banks.mjs','core.mjs','style.css',
  'mobile.mjs','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','banks/catalog.json'];
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  const urls = shell.map(path => new Request(new URL(path,scope), {cache:'reload'}));
  await cache.addAll(urls);
  const catalog = await (await cache.match(new URL('banks/catalog.json',scope))).json();
  await cache.addAll(catalog.map(({id}) => {
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw Error('Invalid bank identifier');
    return new Request(new URL('banks/'+id+'.json',scope), {cache:'reload'});
  }));
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const path = new URL(request.url).pathname;
  const isHome = request.mode === 'navigate' &&
    [new URL(scope).pathname,new URL('index.html',scope).pathname].includes(path);
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const stored = await cache.match(isHome ? new URL('index.html',scope) : request);
    return stored || fetch(request);
  })());
});
