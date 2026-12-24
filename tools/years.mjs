// «Рік на фасаді»: public/city/years.json — [[текст, x, z, x, z, ...]], контур у метрах. Вантажиться, коли гравець уперше зупинився.
const C = { 18: 'XVIII', 19: 'XIX', 20: 'XX' }, P = { early: 'початку', mid: 'середини', late: 'кінця' };
/** дата з OpenStreetMap словами: «1904 року», «кінця XIX століття» */
export function yearText(d) {
  d = String(d).split(';')[0].trim().replace(/^~/, 'приблизно '); let a = ''; if (d.startsWith('приблизно ')) { a = 'приблизно '; d = d.slice(10); } let m;
  if (m = d.match(/^(\d{4})s$/)) return `${a}${m[1]}-х років`; if (m = d.match(/^(\d{4})(-\d\d)*$/)) return `${a}${m[1]} року`; if (m = d.match(/^(\d{4})\.\.(\d{4})$/)) return `${a}${m[1]}–${m[2]} років`; if (m = d.match(/^before (\d{4})$/)) return `, зведений до ${m[1]} року`; if (m = d.match(/^after (\d{4})$/)) return `, зведений після ${m[1]} року`;
  if (m = d.match(/^(?:(early|mid|late) )?C(\d\d)$/)) return `${a}${m[1] ? P[m[1]] + ' ' : ''}${C[m[2]]} століття`; if (d === 'late C19..early C20') return 'межі XIX і XX століть'; if (d === 'late C19..1900s') return 'межі XIX і XX століть'; return '';
}
const KIND = { church: 'Храм', cathedral: 'Храм', chapel: 'Каплиця', school: 'Школа', hotel: 'Готель' }, FEM = { Каплиця: 'зведена', Школа: 'зведена' };
export function yearsIndex(buildings, inBounds) {
  const out = []; let bad = 0; for (const b of buildings) { const t = b.t; if (!t.start_date || !inBounds(b.cx, b.cz) || t.building === 'construction') continue; let y = yearText(t.start_date); if (!y) { bad++; continue; } const k = KIND[t.building] || 'Будинок'; if (FEM[k]) y = y.replace('зведений', FEM[k]); let s = k + (y[0] === ',' ? '' : ' ') + y; if (t.architect && /^[а-яіїєґ'\s;-]+$/i.test(t.architect)) { const l = t.architect.split(';'); s += `. ${l.length > 1 ? 'Архітектори' : 'Архітектор'} ${l.join(' і ')}`; } out.push([s, ...b.p.flatMap(q => [Math.round(q[0] * 2) / 2, Math.round(q[1] * 2) / 2])]); }
  console.log('роки', { будинків: out.length, 'дата незрозуміла': bad }); return out;
}
