// Гра без інтернету. Цей файл — заготовка: під час збірки vite.config.ts дописує список файлів із відбитками й кладе sw.js поруч із грою.
// Ядро зберігається одразу, решта міста — у фоні, коли гра вже запустилась. Файли, що не змінились, другий раз не качаються.
const FILES = /*FILES*/{}, CORE = /*CORE*/[], NAME = 'if-drift';
const at = p => new URL(p, self.registration.scope).href, key = p => at(p) + '?v=' + FILES[p];
const rel = u => { const s = self.registration.scope; return u.startsWith(s) ? decodeURIComponent(u.slice(s.length).split(/[?#]/)[0]) : null; };
const put = async (c, p) => { const k = key(p); if (await c.match(k)) return; const r = await fetch(at(p), { cache: 'no-cache' }); if (!r.ok) throw new Error(p + ' ' + r.status); await c.put(k, r); };
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => Promise.all(CORE.map(p => put(c, p))))));
self.addEventListener('activate', e => e.waitUntil((async () => { const c = await caches.open(NAME), keep = new Set(Object.keys(FILES).map(key)); for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || q.headers.has('range')) return; let p = rel(q.url); if (p === null) return; if (p === '' || q.mode === 'navigate' && !(p in FILES)) p = 'index.html'; if (!(p in FILES)) return;
  e.respondWith((async () => { const c = await caches.open(NAME), k = key(p), o = await c.match(k); if (o) return o; const r = await fetch(q); if (r.ok && r.status === 200) c.put(k, r.clone()).catch(() => { }); return r; })());
});
/** сторінка просить докачати все місто й дізнається, скільки вже є */
self.addEventListener('message', e => { if (e.data !== 'all') return; e.waitUntil((async () => {
  const c = await caches.open(NAME), l = Object.keys(FILES), say = (n, err) => e.source?.postMessage({ off: n / l.length, err }); let n = 0, bad = 0; const next = l.slice(); await Promise.all([0, 1, 2].map(async () => { while (next.length) { const p = next.shift(); try { await put(c, p); n++; } catch { bad++; } if (n % 8 === 0) say(n); } })); say(n, bad);
})()); });
