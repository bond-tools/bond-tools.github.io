/*
 * The service worker: what makes the app work with no connection, and what receives files that
 * other apps share into it. Plain JavaScript, no library. The build step in vite.config.js
 * replaces the two markers below with the list of built files and the build id.
 *
 * Rules (docs/ARCHITECTURE.md section 5):
 *  - Install caches every file of this build. If one file fails, the install fails and the
 *    previous version keeps running: never a half-cached app.
 *  - Never take over on its own. The page shows "Update ready"; the owner's tap sends
 *    {type: 'SKIP_WAITING'}.
 *  - Only this app's own files are ever fetched. Nothing is requested from another server.
 */

/** @type {{url: string, hash: string}[]} */
const PRECACHE = [{"url":"/app/settings/index.html","hash":"925b578197095062"},{"url":"/app/share/index.html","hash":"c9da2b07b51a0e9a"},{"url":"/assets/archivo-latin-400-normal-C81ewxNO.woff2","hash":"07f9160163da2ec0"},{"url":"/assets/archivo-latin-500-normal-CGugC8dq.woff2","hash":"ab74eca5ad115fe4"},{"url":"/assets/archivo-latin-600-normal-3BBy0ZsW.woff2","hash":"d9e8c29fdd348edd"},{"url":"/assets/archivo-latin-700-normal-D9cHMWGj.woff2","hash":"abada6cd4c92a9a7"},{"url":"/assets/backup-ysj3NZNF.js","hash":"17ccf41e6c6a5075"},{"url":"/assets/coming-ChJsoUKE.css","hash":"24d1918f79ce94c7"},{"url":"/assets/coming-vjzFVmAQ.js","hash":"264878aded162803"},{"url":"/assets/IBMPlexMono-Medium-Latin1-CfBEoGIJ.woff2","hash":"41201b658a328b9d"},{"url":"/assets/IBMPlexMono-Regular-Latin1-DYPusg7z.woff2","hash":"e8993d946649b9d0"},{"url":"/assets/inbox-Czugqkq5.js","hash":"507723549974bd07"},{"url":"/assets/incoming-CDwqfWnA.js","hash":"eaf08c90856cbd16"},{"url":"/assets/launcher-BGM4l1ZR.js","hash":"a3a98cf102cf0630"},{"url":"/assets/launcher-C1RZApzm.css","hash":"cac57dff629bb42d"},{"url":"/assets/page-Di5jCSKJ.css","hash":"166398fbc5fe4777"},{"url":"/assets/page-KYyiTBHc.js","hash":"c3a490ff9d6d8be5"},{"url":"/assets/reach-BmyiDXDU.js","hash":"87cd80b61691cc7f"},{"url":"/assets/scanner-BunYj7PL.css","hash":"dcc22f4bdf0098e9"},{"url":"/assets/scanner-Cp33T7BO.js","hash":"d6b5548b1ef09cce"},{"url":"/assets/settings-Boswt1lc.js","hash":"139beed6be87498c"},{"url":"/assets/settings-i-Ci_UyV.css","hash":"76cd09ae0a6a2d4a"},{"url":"/assets/share-BtoX1YmR.js","hash":"b610ca0c500b0847"},{"url":"/assets/share-CcYEYH1O.css","hash":"b4a1dfa00b283361"},{"url":"/assets/tools-AoK7GdGH.js","hash":"4652607dddc116d2"},{"url":"/assets/worker-DvuVzJ8X.js","hash":"a7e1798197bdd5cb"},{"url":"/doc-scanner/index.html","hash":"f5b4a7328fd36cec"},{"url":"/expense-log/index.html","hash":"a87a629ae5d671e1"},{"url":"/icons/icon-192.png","hash":"7ce6ef9092c7e0d5"},{"url":"/icons/icon-512.png","hash":"ac3e9fe717d18561"},{"url":"/icons/icon-maskable-512.png","hash":"9b26cce36ac706cf"},{"url":"/icons/shortcut-card-96.png","hash":"dd6a2402751e4401"},{"url":"/icons/shortcut-expenses-96.png","hash":"275311cf3d0a1790"},{"url":"/icons/shortcut-scanner-96.png","hash":"8187a77f82056ab3"},{"url":"/index.html","hash":"478e4af4fc002997"},{"url":"/licences/archivo-licence.txt","hash":"c3c8402eec0e31dc"},{"url":"/licences/ibm-plex-mono-licence.txt","hash":"37784b44044a4ffd"},{"url":"/manifest.webmanifest","hash":"8d86aadcae2607b3"},{"url":"/qr-card/index.html","hash":"257b0e33fd4171ae"},{"url":"/robots.txt","hash":"331ea9090db0c9f6"},{"url":"/sign-and-fill/index.html","hash":"ebfe6a1d0a563ffb"}];
const BUILD_ID = "0.2.6+4b9e3e7.2026-12-08";

const CACHE_PREFIX = 'tools-build-';
const CACHE_NAME = CACHE_PREFIX + BUILD_ID;
const INCOMING_CACHE = 'tools-incoming';
const SHARE_ACTION = '/app/share/receive';
const SHARE_LANDING = '/app/share/';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // cache: 'reload' goes to the network, past the browser's own HTTP cache, so a new build
      // never stores a stale copy of a file.
      await Promise.all(
        PRECACHE.map(async (entry) => {
          const response = await fetch(new Request(entry.url, { cache: 'reload' }));
          if (!response.ok) throw new Error('could not cache ' + entry.url + ': ' + response.status);
          await cache.put(entry.url, response);
        }),
      );
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data && data.type === 'GET_BUILD_ID' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ buildId: BUILD_ID });
  }
});

/** A folder path means that folder's index.html. */
function cacheKeyFor(url) {
  let path = url.pathname;
  if (path.endsWith('/')) path += 'index.html';
  return path;
}

async function fromCache(request) {
  const url = new URL(request.url);
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(cacheKeyFor(url));
  if (hit) return hit;
  // Not part of this build (a file from a newer or older build, or a mistyped path): try the
  // network, and if there is none say so plainly.
  try {
    return await fetch(request);
  } catch {
    return new Response('This page is not saved on the device and there is no connection.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

/** Files shared into the app arrive as a form POST that only the service worker can read. */
async function receiveShare(request) {
  // What did not arrive, for the landing page to say: a share that lost files without a word
  // would read as "it is all in the app now".
  let missed = 0;
  let unread = false;
  try {
    const form = await request.formData();
    const cache = await caches.open(INCOMING_CACHE);
    // A form sent with no file chosen still carries one part: an unnamed file of no bytes. That
    // is nothing shared, and listing it would show a "shared-file, 0 B" that never existed.
    const files = form.getAll('files').filter((value) => typeof value !== 'string' && (value.size > 0 || value.name));
    for (const file of files) {
      try {
        const id = self.crypto.randomUUID();
        const headers = new Headers({
          'Content-Type': file.type || 'application/octet-stream',
          'Content-Length': String(file.size),
          'X-Tools-Name': encodeURIComponent(file.name || 'shared-file'),
          'X-Tools-Received': String(Date.now()),
        });
        await cache.put('/__incoming/' + id, new Response(file, { headers }));
      } catch {
        // One file that cannot be kept (a full device) does not cost the ones after it.
        missed++;
      }
    }
  } catch {
    unread = true;
  }
  // Always the landing page, never an error page. app/src/share-in.ts reads `missed`.
  const told = unread ? '?missed=all' : missed > 0 ? '?missed=' + missed : '';
  return Response.redirect(SHARE_LANDING + told, 303);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.method === 'POST' && url.pathname === SHARE_ACTION) {
    event.respondWith(receiveShare(request));
    return;
  }
  if (request.method !== 'GET') return;
  if (url.pathname.startsWith('/__incoming/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(INCOMING_CACHE);
        return (await cache.match(url.pathname)) || new Response('', { status: 404 });
      })(),
    );
    return;
  }
  event.respondWith(fromCache(request));
});
