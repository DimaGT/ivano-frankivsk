// Адреси для пошуку «Знайди свій дім»: public/city/addr.json — { s: [вулиця, x, z], h: [[індекс вулиці, 'номер', x, z, ...]] }. Вантажиться лише під час пошуку.
const fix = (s) => s.replace(/\s+/g, ' ').replace(/[’`ʼ]/g, "'").trim();
/** «Галицька», «вул.Мазепи» → назва з карти, якщо така вулиця там є */
const key = (s) => fix(s).toLowerCase().replace(/вулиця|вул\.?|проспект|бульвар|площа|набережна|провулок|майдан/g, ' ').replace(/\(.*?\)/g, '').replace(/і/g, 'i').replace(/[-.\s]+/g, ' ').trim();
export function addressIndex(elements, roads, names, { center, inBounds }) {
  const S = new Map(), byKey = new Map(); // вулиці карти: точка — середина найдовшого шматка
  for (const r of roads) { if (r.n < 0) continue; const L = r.L.at(-1), n = names[r.n], o = S.get(n), m = r.p[r.p.length >> 1]; if (!inBounds(m[0], m[1])) continue; if (!o || L > o.L) S.set(n, { L, x: m[0], z: m[1], h: new Map() }); byKey.set(key(n), n); }
  let miss = 0; for (const e of elements) {
    const t = e.tags || {}, num = t['addr:housenumber'], st = t['addr:street'] || t['addr:place']; if (!num || !st) continue; const g = e.members?.find(m => m.geometry && m.role !== 'inner'), c = g ? center({ geometry: g.geometry }) : center(e); if (!c || !inBounds(c[0], c[1])) continue;
    let n = S.has(fix(st)) ? fix(st) : byKey.get(key(st)); if (!n) { if (!t.building || !/^[а-яіїєґ'\s\-.\d]+$/i.test(st)) continue; n = fix(st); S.set(n, { L: 0, x: c[0], z: c[1], h: new Map() }); byKey.set(key(n), n); miss++; }
    for (const q of String(num).split(/[;]/)) { const k = fix(q).toUpperCase(), h = S.get(n).h; if (k && (!h.has(k) || t.building)) h.set(k, [Math.round(c[0]), Math.round(c[1])]); }
  }
  const s = [], h = []; for (const [n, o] of [...S].sort((a, b) => a[0].localeCompare(b[0], 'uk'))) { s.push([n, Math.round(o.x), Math.round(o.z)]); h.push([...o.h].sort((a, b) => parseInt(a[0]) - parseInt(b[0]) || a[0].localeCompare(b[0], 'uk')).flatMap(([k, [x, z]]) => [k, x, z])); }
  console.log('адреси', { вулиць: s.length, номерів: h.reduce((a, q) => a + q.length / 3, 0), 'поза картою вулиць': miss }); return { s, h };
}
