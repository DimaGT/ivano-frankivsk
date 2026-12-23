// Великі житлові комплекси: скільки поверхів і як виглядає фасад (малюнок — у шейдері міста, st 7, src/map/materials.ts).
// Поверхи й кольори — за сторінками забудовників на ЛУН; самі зображення в гру не потрапляють.
// lv — число або функція (номер корпусу, id) -> поверхи. Номер стилю zk: 1 Millennium, 2 Family Plaza, 3 «Центральний», 4 Manhattan, 5 Manhattan Up, 6 Comfort Park, 7 «Містечко Липки», 8 — решта новобудов, 9 «Акварелі», 10 Lake Park, 11 HydroPark DeLuxe, 12 «Листопад», 13 «Квартал Галицький».
const near = (x, z, r) => (b) => Math.hypot(b.cx - x, b.cz - z) < r;
const st = (re) => (b) => re.test(b.t['addr:street'] || ''), nm = (re) => (b) => re.test(b.t.name || ''), any = (...f) => (b) => f.some(q => q(b)), all = (...f) => (b) => f.every(q => q(b));
const korp = (b) => +((b.t['addr:housenumber'] || '').match(/к\s?(\d+)/)?.[1] || 0);
/** у карті ще «будується», а насправді стоїть */
export const BUILT = new Set([1222473690]);
export const COMPLEXES = [
  { zk: 1, n: 'Millennium', at: [-2270, 1350], is: any(nm(/Millennium/i), all(st(/Приозерна/), near(-2290, 1360, 150), b => b.t.building === 'apartments')), lv: 10 },
  { zk: 2, n: 'Family Plaza', at: [105, -1190], is: any(nm(/Family Plaza/i), all(st(/Юліана Пелеша/), b => b.t.building === 'apartments')), lv: b => korp(b) === 9 ? 16 : 11 },
  { zk: 3, n: 'Центральний', at: [125, 745], is: all(st(/Андрія Мельника/), b => /^10\b/.test(b.t['addr:housenumber'] || ''), b => b.t.building === 'apartments'), lv: b => ({ 1: 9, 2: 8, 3: 11, 4: 9, 5: 7, 6: 10, 7: 9, 8: 8, 9: 11, 10: 9, 11: 6 })[korp(b)] || 9 },
  { zk: 4, n: 'Manhattan', at: [-1600, 235], is: all(st(/Ленкавського/), b => /^34 /.test(b.t['addr:housenumber'] || ''), b => b.t.building === 'apartments'), lv: b => ({ 7: 15, 9: 14, 10: 13, 11: 13 })[korp(b)] || 14 },
  { zk: 5, n: 'Manhattan Up', at: [-1790, 238], is: all(near(-1790, 238, 42), b => !b.t['addr:street'] && b.A > 400), lv: b => b.A > 1000 ? 12 : 11 },
  { zk: 6, n: 'Comfort Park', at: [-290, -2300], is: any(nm(/Comfort Park/i), all(st(/Хіміків/), b => b.t.building === 'apartments', near(-250, -2300, 170), b => +b.t['building:levels'] === 13)), lv: 13 },
  { zk: 9, n: 'Акварелі', at: [0, 0], is: nm(/ЖК Акварелі/), lv: 16 },
  { zk: 10, n: 'Lake Park', at: [0, 0], is: nm(/ЖК Lake Park/), lv: 16 },
  { zk: 11, n: 'HydroPark DeLuxe', at: [0, 0], is: nm(/ЖК HydroPark/), lv: 15 },
  { zk: 12, n: 'Листопад', at: [0, 0], is: nm(/ЖК Листопад/), lv: 16 },
  { zk: 13, n: 'Квартал Галицький', at: [0, 0], is: nm(/ЖК Квартал Галицький/), lv: (b) => +b.t['building:levels'] || 11 },
  { zk: 7, n: 'Містечко Липки', at: [-1880, 1470], is: all(st(/Мазепи/), b => /^164,/.test(b.t['addr:housenumber'] || '')), lv: 9 },
];
export function complexOf(b) { return COMPLEXES.find(c => c.is(b)) || null; }
export const complexLevels = (c, b) => typeof c.lv === 'function' ? c.lv(b) : c.lv;
/** поверховість багатоквартирних без даних: медіана сусідніх багатоквартирних (спершу з тієї ж вулиці) */
export function guessLevels(b, list) {
  const l = list.filter(q => q !== b && q.lv0 && q.t.building === 'apartments' && Math.hypot(q.cx - b.cx, q.cz - b.cz) < 150), s = l.filter(q => q.t['addr:street'] && q.t['addr:street'] === b.t['addr:street']), u = (s.length > 1 ? s : l).map(q => q.lv0).sort((a, c) => a - c);
  return u.length ? Math.round(u[u.length >> 1]) : 0;
}
