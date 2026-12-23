// Облаштування головних вулиць центру за фото: підстрижені дерева, кулясті крони в клумбах на стометрівці,
// низькі огородження вздовж тротуарів, парні ліхтарі. Контактна мережа — tools/wires.mjs.
const h1 = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** вулиці, де фасади, дерева й тротуари опрацьовано детальніше */
export const MAIN = /^(вулиця (Гетьмана Мазепи|Січових Стрільців|Незалежності|Шевченка|Михайла Грушевського|Василіянок|Івана Франка|Дмитра Вітовського|Михайла Павлика|Богдана Лепкого|Євгена Коновальця|Михайла Мулика|Чорновола|Короля Данила)|(Галицька|Бельведерська|Грюнвальдська|Дністровська|Шпитальна|Новгородська|Вірменська|Тринітарська|Вовчинецька) вулиця|(Північний|Південний) бульвар|(площа|Площа) (Ринок|Міцкевича|Шептицького)|майдан Шептицького|Вічевий майдан|Європейська площа)$/;
const FENCED = /^(вулиця (Гетьмана Мазепи|Січових Стрільців|Незалежності|Михайла Грушевського|Василіянок|Богдана Лепкого|Чорновола)|(Галицька|Бельведерська|Вовчинецька) вулиця|(Північний|Південний) бульвар)$/;
/** ctx: roads, names, chunks (Map), C(x,z), at(r,s), roadGap, bldGap, inBuilding, inBounds, crossings, posts: стовпи, які не можна перекривати */
export function placeCentre({ roads, names, chunks, C, at, roadGap, bldGap, inBuilding, inBounds, crossings, posts }) {
  const near = (x, z, R = 1100) => Math.hypot(x, z) < R, nm = r => names[r.n] || '', main = roads.filter(r => MAIN.test(nm(r)) && r.br < 0), walk = roads.filter(r => r.c === 5 && /Незалежності|Вітовського|Павлика|Міцкевича|Вічевий/.test(nm(r)));
  const seg = (list) => { const g = new Map(); for (const r of list) for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s <= L; s += 10) { const k = Math.floor((a[0] + (b[0] - a[0]) * s / (L || 1)) / 20) + '_' + Math.floor((a[1] + (b[1] - a[1]) * s / (L || 1)) / 20); let q = g.get(k); if (!q) g.set(k, q = new Set()); q.add([a, b, r]); } } return (x, z, m) => { let d = 99, R = null; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [a, b, r] of g.get((Math.floor(x / 20) + i) + '_' + (Math.floor(z / 20) + j)) || []) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), e = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - r.w / 2; if (e < d) { d = e; R = r; } } return d < m ? [d, R] : null; }; };
  const nearMain = seg(main.filter(r => r.c < 5)), nearWalk = seg(walk), st = { pollard: 0, ball: 0, fence: 0, lamps: 0 };
  // дерева: на стометрівці — кулясті в клумбах, уздовж проїжджих головних вулиць — підстрижені
  for (const c of chunks.values()) {
    const extra = []; for (const t of c.trees) { const [x, z, k] = t; if (k || !near(x, z, 1500)) continue; if (nearWalk(x, z, 7)) { t[2] = 3; t[3] = .9 + h1(x, z) * .3; extra.push([x, z]); st.ball++; } else if (nearMain(x, z, 5.5)) { t[2] = 2; t[3] = .85 + h1(x, z) * .35; st.pollard++; } }
    for (const [x, z] of extra) if (roadGap(x, z, 6) > -40) (c.ex ||= []).push([x, z, h1(x, z) * 3, 40, 1.15]);
    // парні ковані ліхтарі пішохідної частини
    for (const l of c.lamps) if (l[4] === 1 && near(l[0], l[1]) && nearWalk(l[0], l[1], 4)) { l[4] = 2; st.lamps++; }
  }
  // огородження: секції по 2 м серіями, з розривами біля переходів, перехресть, воріт і зупинок
  const stops = [...chunks.values()].flatMap(c => c.ex || []).filter(e => e[3] === 11), lamps = [...chunks.values()].flatMap(c => c.lamps), trees = [...chunks.values()].flatMap(c => c.trees).filter(t => near(t[0], t[1], 1700));
  for (const r of main) {
    if (r.c > 2 || !FENCED.test(nm(r))) continue; const T = r.L.at(-1);
    for (const sd of [1, -1]) for (let s = 7; s < T - 7; s += 2.06) {
      if (h1(Math.floor(s / 26) + r.n * 7.3, sd + r.p[0][0]) < .42) continue; const a = at(r, s), b = at(r, s + .6), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .3 || !near(a[0], a[1], 1700)) continue;
      const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, o = (r.w / 2 + .62) * sd, x = a[0] - uz * o, z = a[1] + ux * o; if (!inBounds(x, z) || inBuilding(x, z) || bldGap(x, z) < 1.4) continue;
      if (roadGap(x + ux * 2.4, z + uz * 2.4) < .45 || roadGap(x - ux * 2.4, z - uz * 2.4) < .45 || roadGap(x, z) < .5) continue;
      if (crossings.some(q => Math.hypot(q[0] - x, q[1] - z) < r.w / 2 + 4.2) || stops.some(q => Math.hypot(q[0] - x, q[1] - z) < 11) || lamps.some(q => Math.abs(q[0] - x) < 1.1 && Math.abs(q[1] - z) < 1.1) || trees.some(q => Math.abs(q[0] - x) < 1 && Math.abs(q[1] - z) < 1) || posts.some(q => Math.abs(q[0] - x) < 1.15 && Math.abs(q[1] - z) < 1.15)) continue;
      (C(x, z).kn ||= []).push([x, z, Math.atan2(uz, ux), /Мазепи|Стрільців|Незалежності/.test(nm(r)) ? (Math.floor(s / 2.06) % 2) : 2]); st.fence++;
    }
  }
  console.log('центр', st);
}
