// Раніше гра жила на головній і зберігала себе для роботи без інтернету. Тепер вона на /app/, а цей файл прибирає старого помічника, щоб тут відкривалась сторінка релізу.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  const c = await caches.open('if-drift'), root = self.registration.scope; for (const r of await c.keys()) if (!r.url.startsWith(root + 'app/')) await c.delete(r);
  await self.registration.unregister(); for (const w of await self.clients.matchAll({ type: 'window' })) if (!w.url.startsWith(root + 'app')) w.navigate(w.url).catch(() => { });
})()));
