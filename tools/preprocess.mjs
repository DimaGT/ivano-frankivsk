// data/raw.json (OSM) -> public/city/index.json + public/city/<cx>_<cz>.json
// Метрична проєкція: x — схід, z — південь, центр — ратуша. Координати у файлах — дециметри/сантиметри (див. нижче).
import fs from 'node:fs';
import ClipperLib from 'clipper-lib';
import { placeSigns, palIndex } from './business.mjs';
import { placeObjects, FBR } from './objects.mjs';
import { PASS } from './passports.mjs';
import { placeFences } from './fences.mjs';
import { trafficGraph } from './traffic.mjs';
import { MAIN, placeCentre } from './centre.mjs';
import { placeSignals } from './signals.mjs';
import { placePower, placeWires } from './wires.mjs';
import { BUILT, COMPLEXES, complexOf, complexLevels, guessLevels } from './complexes.mjs';
import { addressIndex } from './addresses.mjs';
import { yearsIndex } from './years.mjs';
import { placeGifts } from './gifts.mjs';
import { findExits } from './exits.mjs';
import { PARK, SQUARES, XMAS, PIXEL, alley, parkTrees, parkObjects } from './park.mjs';
/** кольори справжніх фасадів за фото Wikimedia Commons (id контуру OSM -> [r, g, b, поверхи]) */ const FACADE = JSON.parse(fs.readFileSync(new URL('../data/facades.json', import.meta.url)));
import { UPS, onRail, railNear } from '../src/map/railway.ts';
import { H, setHeights, prepBridge, project, along, len, deckOff, DS } from '../src/map/heights.ts';

const LAT0 = 48.9226, LON0 = 24.7111, CH = 500, S = 100;
const MLAT = 111320, MLON = 111320 * Math.cos(LAT0 * Math.PI / 180);
const root = new URL('..', import.meta.url);
const raw = JSON.parse(fs.readFileSync(new URL('data/raw.json', root)));
const X = p => (p.lon - LON0) * MLON, Z = p => -(p.lat - LAT0) * MLAT;
const geo = g => g.filter(Boolean).map(p => [X(p), Z(p)]);

let seed = 1337;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const hash = id => { let h = (id ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const MIN = [-2600, -2800], MAX = [2950, 2500];
const inBounds = (x, z) => x > MIN[0] && x < MAX[0] && z > MIN[1] && z < MAX[1];

// ---------- визначні місця: модель (landmarks.ts), рамка [центр x, z, кут°], назва на мапі ----------
const LM = {
  88299213: [10, -52.5, -17, 61.3, 'Ратуша'], 153062320: [11, 454.9, 548.8, 13.3, 'Готель «Надія»'], 1103143293: [12, 458, 547.1, -166.7, ''], 3223387: [13, 568.2, 554.8, -76.4, 'Драмтеатр ім. І. Франка'],
  221801657: [14, -317.6, 320.1, 132.5, 'Nadiya Palace'], 2093892: [15, -158.6, 124.2, 53.4, 'Медичний університет'], 133321875: [16, 60.3, -381.6, 147.2, 'Центральний ринок'], 135210961: [17, 906, -297.2, 75.1, 'Залізничний вокзал'],
  235034868: [18, -185.3, 20.4, 30.5, 'Катедральний собор'], 41046900: [19, 157, -18.1, 175.6, '«Білий дім» (ОДА)'], 339755712: [20, -1458.3, 1146.4, 140.4, 'ЖК «Парус»'], 135211015: [21, -2076.4, 1677.1, 52.1, 'Сільпо на Мазепи'],
  264436337: [22, -268.1, -787.2, -8.3, 'Panorama Plaza'], 88387054: [23, 0, 0, 0, 'Велмарт'],
};
// дрібні об'єкти: [x, z, кут°, вид, довжина]; 1 міст, 2 пірс, 3–4 фонтани (extra() у landmarks.ts)
const EXTRA = [[-1741.1, 1073.6, 54.7, 1, 54], [514, 515, 0, 3, 0], [-221, 258, 0, 4, 0]];
const PLACES = [['Міське озеро', -1474, 800], ['Міст на острів Закоханих', -1741, 1074], ['Фонтан біля театру', 514, 515], ['Вічевий майдан', -221, 258]];
// мережі: регулярний вираз, номер вивіски, назва на мапі
const SHOPS = [[/^АТБ/i, 24, 'АТБ'], [/^Сільпо/i, 25, 'Сільпо'], [/^Рукавичка/i, 26, 'Рукавичка'], [/^Близенько/i, 27, 'Близенько'], [/^Таврія/i, 28, 'Таврія В'], [/^Сім23/i, 29, 'Сім23'], [/^Thrash/i, 30, 'Thrash!'], [/^Eurospar/i, 31, 'Eurospar'], [/^METRO/i, 32, 'METRO'], [/^Епіцентр/i, 33, 'Епіцентр'], [/^Veles Mall/i, 47, 'Veles Mall'], [/^Torba/i, 48, 'Torba']];

// ---------- класифікація ----------
const HW = {
  primary: [0, 12], primary_link: [1, 6.5], secondary: [1, 10], secondary_link: [1, 6.5], tertiary: [2, 8.5], tertiary_link: [2, 6],
  residential: [3, 7], unclassified: [3, 7], living_street: [3, 6.5], service: [4, 4.6], pedestrian: [5, 6],
};
const FOOT = { footway: 2.2, path: 1.6, steps: 2.4, cycleway: 2.4, track: 2.6 };

const names = [], nameIdx = new Map();
const nameId = n => { if (!n) return -1; if (!nameIdx.has(n)) { nameIdx.set(n, names.length); names.push(n); } return nameIdx.get(n); };
const PRIORITY = /^вулиця (Гетьмана Мазепи|Січових Стрільців)$/;

const terrain = JSON.parse(fs.readFileSync(new URL('data/terrain.json', root))); setHeights(terrain);
const bridges = [];
const roads = [], foots = [], areas = [], buildings = [], water = [], woods = [], treesRaw = [], rails = [], crossings = [], signals = [], parks = [];

function ringsOf(rel, inner = false) {
  const parts = rel.members.filter(m => m.type === 'way' && m.geometry && (inner ? m.role === 'inner' : m.role === 'outer' || !m.role)).map(m => geo(m.geometry));
  const rings = []; const eq = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;
  while (parts.length) {
    let r = parts.pop(), ok = true;
    while (ok && !eq(r[0], r[r.length - 1])) {
      ok = false;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i], e = r[r.length - 1];
        if (eq(p[0], e)) r = r.concat(p.slice(1)); else if (eq(p[p.length - 1], e)) r = r.concat(p.slice().reverse().slice(1)); else continue;
        parts.splice(i, 1); ok = true; break;
      }
    }
    if (r.length > 3) rings.push(r);
  }
  return rings;
}
const parkEl = raw.elements.find(e => e.id === PARK && e.type === 'way'), PK = parkEl ? geo(parkEl.geometry).slice(0, -1) : null, inP0 = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
if (PK) for (const p of SQUARES) areas.push({ p, ped: true });
const roofs = []; const polyLen = p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };
const closed = p => p.length > 3 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.05;

for (const e of raw.elements) {
  const t = e.tags || {};
  if (e.type === 'node') {
    const x = X(e), z = Z(e);
    if (t.natural === 'tree') treesRaw.push([x, z]);
    if (t.highway === 'crossing') crossings.push([x, z]);
    if (t.highway === 'traffic_signals') signals.push([x, z, t]);
    continue;
  }
  const rings = e.type === 'relation' ? (e.members ? ringsOf(e) : []) : e.geometry ? [geo(e.geometry)] : [];
  for (const p of rings) {
    if (p.length < 2) continue;
    if ((t.building || LM[e.id]) && t.building !== 'roof') { if (closed(p) && (t.building !== 'construction' || BUILT.has(e.id))) buildings.push({ p: p.slice(0, -1), t, id: e.id }); }
    else if (t.building === 'roof') { if (closed(p)) roofs.push(p.slice(0, -1)); }
    else if (t['building:part']) continue;
    else if (t.highway) {
      if (t.area === 'yes' && closed(p)) { areas.push({ p: p.slice(0, -1), ped: t.highway === 'pedestrian' }); continue; }
      const under = t.tunnel && t.tunnel !== 'building_passage' && t.tunnel !== 'no';
      const h = HW[t.highway];
      const pw = !h && !under && !t.bridge ? alley(e.id, t, p[p.length >> 1], PK, inP0) : 0; if (pw) { roads.push({ br: -1, p, ids: e.nodes, c: 5, w: pw, n: -1, one: 0, lanes: 0, tw: 0, pk: 1, id: e.id }); continue; } // мощена алея парку — як пішохідна вулиця: бруківка, ліхтарі, люди
      if (h) {
        if (under && h[0] > 3) continue;
        let w = h[1]; const lanes = parseInt(t.lanes) || 0;
        if (lanes && h[0] < 4) w = Math.max(lanes * 3.4 + 0.8, 6);
        else if (t.oneway === 'yes' && h[0] < 3) w = 7.6;
        if (t.width && h[0] < 5) w = Math.max(w * 0.8, Math.min(18, parseFloat(t.width) || w));
        const br = t.bridge && t.bridge !== 'no' && h[0] < 4 && polyLen(p) > 30 ? bridges.push({ p, w, foot: 0, c: h[0], n: t.name || '', id: e.id }) - 1 : -1;
        roads.push({ br, p, ids: e.nodes, c: h[0], w, n: nameId(t.name), one: t.oneway === 'yes' || t.junction === 'roundabout' ? 1 : 0, lanes, round: t.junction === 'roundabout', tw: t.trolley_wire && t.trolley_wire !== 'no' ? 1 : 0, mn: MAIN.test(t.name || '') && h[0] < 6, pr: PRIORITY.test(t.name || '') });
      } else if (FOOT[t.highway] && t.bridge && t.bridge !== 'no' && t.highway !== 'steps' && e.id !== 88299810 && polyLen(p) > 14) bridges.push({ p, w: t.highway === 'cycleway' ? 3 : 3.2, foot: 1, c: 9, n: t.name || '', id: e.id });
      else if (FOOT[t.highway] && !under && t.indoor !== 'yes' && e.id !== 88299810) foots.push({ p, w: FOOT[t.highway], park: 0 });
    }
    else if (t.natural === 'water') { if (closed(p)) water.push({ poly: p.slice(0, -1), n: t.name, riv: t.water === 'river', isl: e.type === 'relation' ? ringsOf(e, true).filter(closed).map(q => q.slice(0, -1)) : [] }); }
    else if (t.waterway) { if (!t.tunnel) water.push({ line: p, w: t.waterway === 'river' ? 9 : 2.2 }); }
    else if (t.railway) rails.push({ p, w: 3, br: t.bridge && polyLen(p) > 60 ? 1 : 0 });
    else if (t.natural === 'wood' || t.landuse === 'forest' || t.leisure === 'garden') { if (closed(p)) woods.push(p.slice(0, -1)); }
    else if (t.leisure === 'park') { if (closed(p)) parks.push(p.slice(0, -1)); }
    else if (t.natural === 'tree_row') for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < L; s += 7) treesRaw.push([a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L]); }
    else if (t.place === 'square' && closed(p)) areas.push({ p: p.slice(0, -1), ped: true });
  }
}
console.log({ roads: roads.length, foots: foots.length, buildings: buildings.length, water: water.length, areas: areas.length, woods: woods.length });

// ---------- просторова сітка сегментів ----------
class Grid {
  constructor(c) { this.c = c; this.m = new Map(); }
  add(x0, z0, x1, z1, o) {
    const c = this.c;
    for (let i = Math.floor(Math.min(x0, x1) / c); i <= Math.floor(Math.max(x0, x1) / c); i++)
      for (let j = Math.floor(Math.min(z0, z1) / c); j <= Math.floor(Math.max(z0, z1) / c); j++) {
        const k = i * 100003 + j; let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(o);
      }
  }
  near(x, z, r) {
    const c = this.c, s = new Set();
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (const o of this.m.get(i * 100003 + j) || []) s.add(o);
    return s;
  }
}
const segD = (x, z, s) => { const dx = s.x1 - s.x0, dz = s.z1 - s.z0; let t = ((x - s.x0) * dx + (z - s.z0) * dz) / (dx * dx + dz * dz || 1); t = Math.max(0, Math.min(1, t)); return Math.hypot(x - s.x0 - dx * t, z - s.z0 - dz * t); };
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };

// ---------- мости: висотний профіль ----------
for (const r of roads) if (r.br >= 0) r.bo = bridges[r.br]; // посилання на об'єкт: індекси нижче зсуваються
{ // тротуари-мости поруч з автомобільним стають його частиною
  const st = new Set([344244285, 344289972, 344289974, 545802770]); for (let i = bridges.length - 1; i >= 0; i--) if (st.has(bridges[i].id)) bridges.splice(i, 1);
  bridges.push({ p: [[944, -210], [995, -224], [1009, -228], [1065, -246], [1109, -272]], w: 3.2, foot: 1, c: 9, n: 'Перехід над коліями', id: 1 }); // вокзал: у OSM він порізаний на шматки зі сходами
  const cars = bridges.filter(b => !b.foot).map(b => prepBridge({ ...b, p: b.p.flat() }));
  for (let i = bridges.length - 1; i >= 0; i--) { const b = bridges[i]; if (b.foot && cars.some(c => { const m = b.p[b.p.length >> 1], q = [(b.p[0][0] + m[0]) / 2, (b.p[0][1] + m[1]) / 2]; return [m, q].some(v => { const r = project(c, v[0], v[1]); return !r.out && Math.abs(r.lat) < c.w / 2 + 7; }); })) b.drop = 1; }
}
const key2 = q => Math.round(q[0] * 5) + '_' + Math.round(q[1] * 5), ends = new Map();
for (const b of bridges) if (!b.drop) for (const q of [b.p[0], b.p.at(-1)]) ends.set(key2(q), (ends.get(key2(q)) || 0) + 1);
const HUMP = { 1: [6.2, 16], 153062302: [3.8, 62], 810400542: [5.6, 95], 1394099847: [5.6, 95], 1502414597: [5.6, 95], 1394099848: [5.6, 95], 133061976: [7, 150], 176780567: [1.3, 45] };
const brOut = []; // [міст, індекс у bridges]
for (const b of bridges) { if (b.drop) continue; prepBridge(b.o = { p: b.p.flatMap(q => [+q[0].toFixed(2), +q[1].toFixed(2)]), w: +b.w.toFixed(1), sw: b.foot ? 0 : b.c > 0 && b.w < 9 ? 1.5 : 2.6, foot: b.foot, n: b.n, e: [ends.get(key2(b.p[0])) > 1 ? 0 : 1, ends.get(key2(b.p.at(-1))) > 1 ? 0 : 1], u: [] }); b.gi = brOut.push(b.o) - 1; }
{ // відстань графом до торців, що сходять на землю
  const live = bridges.filter(b => b.o), nd = new Map(); const G = []; live.forEach(b => { [b.p[0], b.p.at(-1)].forEach((q, i) => { if (b.o.e[i]) G.push({ k: key2(q), h: H(q[0], q[1]) }); }); });
  const D = G.map(g => { const d = new Map([[g.k, 0]]); for (let it = 0; it < 6; it++) for (const b of live) { const a = key2(b.p[0]), c = key2(b.p.at(-1)), L = len(b.o); for (const [u, v] of [[a, c], [c, a]]) if (d.has(u) && (d.get(v) ?? 1e9) > d.get(u) + L) d.set(v, d.get(u) + L); } return d; });
  for (const b of live) { const L = len(b.o), n = Math.max(2, Math.ceil(L / DS)), [hm, ramp] = HUMP[b.id] || (b.foot ? [Math.min(2.4, .5 + L * .012), Math.min(40, L * .45)] : [Math.min(3, L * .02), Math.min(60, L * .45)]); b.o.a = [];
    for (let i = 0; i <= n; i++) { const s = L * i / n; let w = 0, h = 0, m = 1e9; D.forEach((d, gi) => { const e = Math.min((d.get(key2(b.p[0])) ?? 1e9) + s, (d.get(key2(b.p.at(-1))) ?? 1e9) + L - s); if (e > 1e8) return; const q = 1 / Math.max(.01, e) ** 1.5; w += q; h += q * G[gi].h; m = Math.min(m, e); }); const t = Math.min(1, m / ramp), base = h / w; b.o.a.push(+(base + hm * t * t * (3 - 2 * t)).toFixed(3)); }
    // що проходить під мостом
    for (const r of [...roads.filter(r => r.br < 0 && r.c < 5), ...rails]) for (let i = 1; i < r.p.length; i++) { const A = r.p[i - 1], B = r.p[i], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l > 900) continue; for (let t = 0; t <= l; t += 2) { const x = A[0] + (B[0] - A[0]) * t / l, z = A[1] + (B[1] - A[1]) * t / l; if (x < b.o.bb[0] - 9 || x > b.o.bb[2] + 9 || z < b.o.bb[1] - 9 || z > b.o.bb[3] + 9) continue; const q = project(b.o, x, z); if (!q.out && Math.abs(q.lat) < b.w / 2 - .5 && q.s > 9 && q.s < L - 9) b.o.u.push([q.s - r.w / 2 - 1.4, q.s + r.w / 2 + 1.4]); } }
    b.o.u.sort((a, c) => a[0] - c[0]); const u = []; for (const q of b.o.u) if (u.length && q[0] <= u.at(-1)[1]) u.at(-1)[1] = Math.max(u.at(-1)[1], q[1]); else u.push(q); b.o.u = u.map(q => q.map(v => +v.toFixed(1)));
    let mx = 0, g = 0; for (let i = 0; i <= n; i++) { const [x, z] = along(b.o, L * i / n); mx = Math.max(mx, b.o.a[i] - H(x, z)); if (i) g = Math.max(g, Math.abs(b.o.a[i] - b.o.a[i - 1]) / (L / n)); } console.log('міст', b.id, b.n, { L: L | 0, w: b.o.w, foot: b.foot, над_землею: +mx.toFixed(1), ухил: +(g * 100).toFixed(1), під: JSON.stringify(b.o.u) }); }
}
for (const r of roads) if (r.bo) r.br = r.bo.gi;

const rg = new Grid(20), bg = new Grid(20), prg = new Grid(40), mng = new Grid(40);
for (const r of roads) for (let i = 1; i < r.p.length; i++) {
  const o = { x0: r.p[i - 1][0], z0: r.p[i - 1][1], x1: r.p[i][0], z1: r.p[i][1], r };
  rg.add(o.x0, o.z0, o.x1, o.z1, o); if (r.pr) prg.add(o.x0, o.z0, o.x1, o.z1, o); if (r.mn) mng.add(o.x0, o.z0, o.x1, o.z1, o);
}
const roadGap = (x, z, R = 14, skip) => { let d = 99; for (const s of rg.near(x, z, R)) if (s.r !== skip) d = Math.min(d, segD(x, z, s) - s.r.w / 2); return d; };
const bldGap = (x, z, R = 6) => { let d = 99; for (const s of bg.near(x, z, R)) d = Math.min(d, segD(x, z, s)); return d; };

// ---------- будівлі ----------
function simplify(p, tol) { // прибрати майже колінеарні вершини
  let q = p.slice(), ch = true;
  while (ch && q.length > 4) {
    ch = false;
    for (let i = 0; i < q.length && q.length > 4; i++) {
      const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const d = L < 0.01 ? 0 : Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / L;
      if (d < tol || Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.1) { q.splice(i, 1); ch = true; i--; }
    }
  }
  return q;
}
// стилі: 0 generic, 1 austrian, 2 soviet, 3 modern, 4 historic/церква, 5 house, 6 industrial
const center = e => e.members && !e.bounds ? null : e.center ? [X(e.center), Z(e.center)] : e.lat ? [X(e), Z(e)] : e.bounds ? [X({ lon: (e.bounds.minlon + e.bounds.maxlon) / 2 }), Z({ lat: (e.bounds.minlat + e.bounds.maxlat) / 2 })] : (g => [g.reduce((s, q) => s + q[0], 0) / g.length, g.reduce((s, q) => s + q[1], 0) / g.length])(geo(e.geometry));
{ // магазини заправок: скляний павільйон до навісу замість звичайного будинку (src/map/passport.ts, t: 'f')
  const FC = [[[236, 240, 236], [.10, .95, .06]], [[20, 92, 52], [.05, .62, .20]], [[24, 40, 92], [1, .62, .02]], [[196, 26, 34], [.75, .05, .05]], [[214, 60, 40], [.8, .08, .03]], [[60, 96, 150], [.08, .32, .85]]]; let n = 0;
  for (const e of JSON.parse(fs.readFileSync(new URL('data/poi_all.json', root))).elements) { if (e.tags?.amenity !== 'fuel') continue; const [x, z] = center(e), nm = e.tags.brand || e.tags.name || ''; if (!inBounds(x, z) || /електро/i.test(nm)) continue; const mid = p => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
    const c = buildings.filter(b => b.id === e.id || (/^(yes|retail|commercial|kiosk)$/.test(b.t.building) && !b.t.shop && !b.t.amenity && !(parseFloat(b.t['building:levels']) > 2))).map(b => { const m = mid(b.p); return { b, m, d: b.id === e.id ? -1 : inPoly(x, z, b.p) ? 0 : Math.hypot(m[0] - x, m[1] - z), A: Math.abs(area(b.p)) }; }).filter(q => q.d < 22 && q.A > 45 && q.A < 800).sort((a, b) => a.d - b.d)[0]; if (!c || PASS[c.b.id]) continue;
    const roof = roofs.map(p => ({ m: mid(p), A: Math.abs(area(p)) })).filter(q => Math.hypot(q.m[0] - x, q.m[1] - z) < 34).sort((a, b) => b.A - a.A)[0]; let to = roof?.m; if (!to) { let bd = 1e9; for (const s of rg.near(c.m[0], c.m[1], 60)) { if (s.r.c > 3) continue; const q = segD(c.m[0], c.m[1], s); if (q < bd) { bd = q; const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((c.m[0] - s.x0) * dx + (c.m[1] - s.z0) * dz) / l)); to = [s.x0 + dx * t, s.z0 + dz * t]; } } } if (!to) continue;
    const bi = FBR.find(q => q[0].test(nm || '-')), [tr, gc] = FC[bi[1]], text = bi[2] || 'МАГАЗИН'; PASS[c.b.id] = { t: 'f', a: [Math.atan2(to[1] - c.m[1], to[0] - c.m[0]) * 180 / Math.PI], w: [222, 224, 226], tr, gc, h: 4.4, sg: [text, bi[3], Math.min(4.4, text.length * .55 + .6), .66, 3.82] }; n++; }
  console.log('магазини заправок', n);
}
const outB = []; const seenB = new Set(); let nGuess = 0; const zkN = {};
for (const b of buildings) { let x = 0, z = 0; for (const q of b.p) { x += q[0] / b.p.length; z += q[1] / b.p.length; } b.cx = x; b.cz = z; b.A = Math.abs(area(b.p)); b.lv0 = parseFloat(b.t['building:levels']) || 0; }
for (const b of buildings) {
  let p = simplify(b.p, 0.12); if (p.length < 3) continue;
  if (area(p) < 0) p.reverse();
  const A = Math.abs(area(p)); if (A < 9) continue;
  let cx = 0, cz = 0; for (const q of p) { cx += q[0] / p.length; cz += q[1] / p.length; }
  if (!inBounds(cx, cz)) continue;
  const key = Math.round(cx) + '_' + Math.round(cz) + '_' + Math.round(A); if (seenB.has(key)) continue; seenB.add(key);
  const t = b.t, k = t.building, H = hash(b.id), D = Math.hypot(cx, cz);
  let lv = b.lv0; const zk = LM[b.id] || PASS[b.id] ? null : complexOf(b); if (zk) { const n = complexLevels(zk, b); lv = zk.zk < 6 ? n : lv || n; zkN[zk.n] = (zkN[zk.n] || 0) + 1; } else if (!lv && k === 'apartments' && A > 200) { lv = guessLevels(b, buildings); if (lv) nGuess++; }
  let prDist = 99; for (const q of [...p, [cx, cz]]) for (const s of prg.near(q[0], q[1], 24)) prDist = Math.min(prDist, segD(q[0], q[1], s));
  const pr = prDist < 22 || PRIORITY.test(t['addr:street'] || '');
  let mnDist = 99; if (!pr && D < 1300) for (const q of [...p, [cx, cz]]) for (const s of mng.near(q[0], q[1], 22)) mnDist = Math.min(mnDist, segD(q[0], q[1], s) - s.r.w / 2);
  const main = mnDist < 15 || D < 1300 && MAIN.test(t['addr:street'] || '');
  const church = /church|cathedral|chapel|temple/.test(k) || (t.amenity === 'place_of_worship' && A > 80);
  let st;
  if (church) st = 4;
  else if (/garage|garages|shed|service|industrial|warehouse|hangar/.test(k) || (k === 'yes' && A < 45)) st = 6;
  else if (/^(house|detached|semidetached_house|terrace)$/.test(k) || (k === 'yes' && D > 750 && A < 230 && lv < 3)) st = 5;
  else if (/commercial|retail|supermarket|office|hotel|mall/.test(k) || (t.shop && !lv)) st = D < 550 && lv < 5 ? 1 : 3;
  else if (zk || lv >= 10) st = zk || H < 0.6 ? 7 : 2; // житлова вежа — не офіс: новобудова або панелька
  else if (k === 'apartments' && lv >= 5) st = D < 550 ? 1 : 2;
  else if (D < 750) st = 1;
  else if (lv >= 4) st = 2; else st = 0;
  if (pr && !church && st !== 6 && st !== 7 && lv <= 5) st = 1;
  if (!lv && !LM[b.id] && Math.hypot(cx - 58.8, cz + 383.9) < 125) lv = A > 250 ? 1 : 2; // ряди довкола критого ринку низькі: купол видно з вулиці
  if (!lv) lv = st === 6 ? 1 : st === 5 ? (A < 90 ? 1 : 2) : st === 1 ? (pr ? 3 : A < 100 ? 1 + (H > .5) : 2 + Math.floor(H * 2)) : st === 3 ? 2 + Math.floor(H * 3) : k === 'apartments' ? 5 : A > 900 ? 3 : 2;
  const FC = FACADE[b.id]; if (FC && !church) { if (!parseInt(t['building:levels'])) lv = FC[3]; if (st !== 2 && st !== 3 && st !== 7) st = 1; }
  lv = Math.max(1, Math.round(lv));
  let kind = church ? 1 : 0;
  const fh = st === 1 ? (pr ? 3.7 : 3.4) : st === 3 ? 3.3 : st === 7 ? 3 : st === 6 ? 2.8 : 2.9;
  let h = parseFloat(t.height) > 5 ? parseFloat(t.height) : lv * fh + (st === 1 ? 0.8 : st === 2 || st === 3 || st === 7 ? 0.7 : 0.2);
  if (church) { h = Math.min(12, 5 + Math.sqrt(A) * 0.28); lv = 1; }
  const lm = LM[b.id]; if (lm) { kind = lm[0]; if (!lm[1]) { lm[1] = cx; lm[2] = cz; } }
  const ps = PASS[b.id]; if (ps) { // паспорт: рамка вздовж довгої осі, для храмів — входом на захід
    kind = 40; h = ps.h; let L = 0, a = 0; p.forEach((q, i) => { const w = p[(i + 1) % p.length], l = Math.hypot(w[0] - q[0], w[1] - q[1]); if (l > L) { L = l; a = Math.atan2(w[1] - q[1], w[0] - q[0]); } }); const ext = a => { const u = p.map(q => q[0] * Math.cos(a) + q[1] * Math.sin(a)); return [Math.min(...u), Math.max(...u)]; }; let A0 = a; if (ps.a) A0 = ps.a[0] * Math.PI / 180; else { const [m, M] = ext(a), [m2, M2] = ext(a + Math.PI / 2); if (M2 - m2 > M - m) A0 = a + Math.PI / 2; } if (ps.t === 'c' && !ps.a && Math.cos(A0) > 0) A0 += Math.PI; const [u0, u1] = ext(A0), [v0, v1] = ext(A0 + Math.PI / 2), u = (u0 + u1) / 2, v = (v0 + v1) / 2; b.ps = { x: u * Math.cos(A0) - v * Math.sin(A0), z: u * Math.sin(A0) + v * Math.cos(A0), a: A0, ps };
  }
  const flat = st === 2 || st === 3 || st === 7 || (st === 6 && A > 60) || (st === 0 && A > 700) || t['roof:shape'] === 'flat';
  const o = { p, h, lv, st, zk: zk?.zk || 8, kind, pr: pr ? 1 : main && st === 1 ? 2 : 0, roof: flat ? 0 : 1, seed: Math.floor(H * 255), cx, cz, A, shop: st === 1 && (pr || D < 450 || t.shop) ? 1 : st === 3 ? 1 : 0, name: t.name, lm, ps: b.ps, cw: FC?.slice(0, 3) };
  outB.push(o);
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) bg.add(p[j][0], p[j][1], p[i][0], p[i][1], { x0: p[j][0], z0: p[j][1], x1: p[i][0], z1: p[i][1], b: o, i });
}
console.log('ЖК', zkN, 'поверхи за сусідами:', nGuess);
const inBuilding = (x, z) => { const s = new Set(); for (const e of bg.near(x, z, 40)) s.add(e.b); for (const b of s) if (inPoly(x, z, b.p)) return true; return false; };

// колізії: ребра стін без ділянок, крізь які проходить проїзд (арки)
for (const b of outB) {
  b.col = [];
  for (let i = 0, j = b.p.length - 1; i < b.p.length; j = i++) {
    const a = b.p[j], c = b.p[i], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.8));
    let st = -1;
    for (let k = 0; k <= n; k++) {
      let ok = k < n;
      if (ok) { const t = (k + .5) / n, x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t; for (const s of rg.near(x, z, 4)) { const D = segD(x, z, s); if (D >= Math.min(2.6, s.r.w / 2)) continue; /* проїзд уздовж стіни її не відчиняє, лише крізь неї */ const l = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) || 1, cross = Math.abs((s.x1 - s.x0) * (c[1] - a[1]) - (s.z1 - s.z0) * (c[0] - a[0])) / l / (L || 1); if (cross < .5 && D > 1.25) continue; ok = false; break; } }
      if (ok && st < 0) st = k;
      if (!ok && st >= 0) { b.col.push([a[0] + (c[0] - a[0]) * st / n, a[1] + (c[1] - a[1]) * st / n, a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]); st = -1; }
    }
  }
}

// ---------- чанки ----------
const chunks = new Map();
const ck = (x, z) => Math.floor(x / CH) + '_' + Math.floor(z / CH);
const C = (x, z) => { const k = ck(x, z); let c = chunks.get(k); if (!c) chunks.set(k, c = { b: [], road: [], side: [], ped: [], ice: [], ground: [], r: [], d: [], lamps: [], trees: [], cross: [], sig: [], cars: [] }); return c; };
for (let x = MIN[0]; x < MAX[0]; x += CH) for (let z = MIN[1]; z < MAX[1]; z += CH) C(x, z);

// ---------- стрічки розмітки: обрізаємо біля перехресть ----------
const nodeUse = new Map();
roads.forEach((r, ri) => { r.L = [0]; for (let i = 1; i < r.p.length; i++) r.L.push(r.L[i - 1] + Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1])); r.ids?.length === r.p.length && r.ids.forEach((n, i) => { let a = nodeUse.get(n); if (!a) nodeUse.set(n, a = []); a.push([ri, i]); }); });
const at = (r, s) => { let i = 1; while (i < r.L.length - 1 && r.L[i] < s) i++; const t = (s - r.L[i - 1]) / (r.L[i] - r.L[i - 1] || 1); return [r.p[i - 1][0] + (r.p[i][0] - r.p[i - 1][0]) * t, r.p[i - 1][1] + (r.p[i][1] - r.p[i - 1][1]) * t]; };
let ribbons = 0;
roads.forEach((r, ri) => {
  const cuts = [], T = r.L[r.L.length - 1];
  r.ids?.length === r.p.length && r.ids.forEach((n, i) => {
    const u = nodeUse.get(n); if (u.length < 2) return;
    let deg = 0; for (const [q, j] of u) deg += (j > 0 ? 1 : 0) + (j < roads[q].p.length - 1 ? 1 : 0);
    let o = 0; for (const [q] of u) if (q !== ri && roads[q].c <= Math.max(r.c, 3) && (roads[q].c < 4 || r.c >= 4)) o = Math.max(o, roads[q].w / 2 + 0.6);
    if (deg > 2 && o) cuts.push([r.L[i] - o, r.L[i] + o]);
  });
  let s = 0; const runs = [];
  for (const [a, b] of cuts) { if (a - s > 3) runs.push([s, a]); s = Math.max(s, b); }
  if (T - s > 3) runs.push([s, T]);
  for (const [a, b] of runs) {
    const n = Math.max(1, Math.ceil((b - a) / 60));
    for (let k = 0; k < n; k++) {
      const u = a + (b - a) * k / n, v = a + (b - a) * (k + 1) / n;
      const pts = [at(r, u)]; for (let i = 0; i < r.L.length; i++) if (r.L[i] > u + .3 && r.L[i] < v - .3) pts.push(r.p[i]); pts.push(at(r, v));
      const m = at(r, (u + v) / 2); if (!inBounds(m[0], m[1])) continue;
      // напрямки на краях беремо з усієї дороги, щоб шматки стикувались
      const pre = u > .5 ? at(r, u - .5) : null, post = v < T - .5 ? at(r, v + .5) : null;
      C(m[0], m[1]).d.push({ br: r.br, p: pts, w: r.w, c: r.c, one: r.one, l: r.lanes, s: u, f: [k === 0 && a > 0 ? 1 : 0, k === n - 1 && b < T ? 1 : 0], pre, post }); ribbons++;
    }
  }
});
/** колія на насипі малюється разом із ним: на землі лишаємо тільки те, що поза ним. Точки кожні 6 м */
const lifted = (x, z) => { const [s, v] = railNear(x, z), u = UPS.find(q => s > q.a - q.r * .8 && s < q.b + q.r * .8); return !!u && v > u.w[0] - .5 && v < u.w[1] + .5; };
for (const r of rails) for (let i = r.p.length - 1; i > 0; i--) { const a = r.p[i - 1], b = r.p[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6); if (n > 1 && UPS.some(u => { const s = railNear(a[0], a[1]), q = railNear(b[0], b[1]); return Math.min(Math.abs(s[1]), Math.abs(q[1])) < 16 && Math.max(s[0], q[0]) > u.a - u.r && Math.min(s[0], q[0]) < u.b + u.r; })) r.p.splice(i, 0, ...Array.from({ length: n - 1 }, (_, k) => [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n])); }
for (const r of rails) for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (lifted(m[0], m[1])) continue; if (inBounds(m[0], m[1])) C(m[0], m[1]).d.push({ p: [a, b], w: 3, c: 6, one: 0, l: 0, s: 0, f: [0, 0], pre: i > 1 ? r.p[i - 2] : null, post: r.p[i + 1] || null }); }

// ---------- полігони поверхонь ----------
const { Clipper, ClipperOffset, JoinType, EndType, ClipType, PolyType, PolyFillType, PolyTree, JS } = ClipperLib;
const I = p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) }));
const buf = (list, extra = 0) => { // list: {p,w}
  const out = [];
  for (const o of list) { const co = new ClipperOffset(2, 0.1 * S); co.AddPath(I(o.p), JoinType.jtRound, EndType.etOpenRound); const s = []; co.Execute(s, (o.w / 2 + extra) * S); out.push(...s); }
  return out;
};
const op = (type, a, b, tree) => { const c = new Clipper(); if (a.length) c.AddPaths(a, PolyType.ptSubject, true); if (b?.length) c.AddPaths(b, PolyType.ptClip, true); const r = tree ? new PolyTree() : []; c.Execute(type, r, PolyFillType.pftNonZero, PolyFillType.pftNonZero); return r; };
const { ctUnion, ctIntersection, ctDifference } = ClipType;
const orient = p => { if (!Clipper.Orientation(p)) p.reverse(); return p; };
const bbox = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a, b, c, d]; };
for (const o of [...roads, ...foots, ...areas]) o.bb = bbox(o.p); for (const w of water) w.bb = bbox(w.poly || w.line);
const hit = (bb, x, z, m) => bb[2] > x - m && bb[0] < x + CH + m && bb[3] > z - m && bb[1] < z + CH + m;

/** стоянки, яких немає в OSM: місце наближене. Перша — поруч з ОККО на Хриплинській, там вечорами збираються */
const LOTS = [[[1351, 742], [1409, 740], [1409, 747], [1419, 747], [1419, 755], [1409, 755], [1409, 772], [1350, 777]]];
for (const [key, c] of chunks) {
  const [ix, iz] = key.split('_').map(Number), x0 = ix * CH, z0 = iz * CH;
  const near = l => l.filter(o => hit(o.bb, x0, z0, 30));
  const rect = [orient([{ X: x0 * S, Y: z0 * S }, { X: (x0 + CH) * S, Y: z0 * S }, { X: (x0 + CH) * S, Y: (z0 + CH) * S }, { X: x0 * S, Y: (z0 + CH) * S }])];
  const rs = near(roads), clean = p => Clipper.CleanPolygons(p, 0.04 * S).filter(q => q.length > 2);
  const drv = rs.filter(r => r.c < 5 && r.br < 0);
  let road = op(ctIntersection, clean(op(ctUnion, [...buf(drv), ...LOTS.filter(p => hit(bbox(p), x0, z0, 1)).map(p => orient(I(p)))])), rect);
  const pedRaw = [...buf(rs.filter(r => r.c === 5)), ...near(areas).filter(a => a.ped).map(a => orient(I(a.p)))];
  let ped = op(ctDifference, op(ctIntersection, clean(op(ctUnion, pedRaw)), rect), road);
  const sideRaw = [...buf(drv.filter(r => r.c < 4), 2.6), ...buf(near(foots)), ...near(areas).filter(a => !a.ped).map(a => orient(I(a.p)))];
  let side = op(ctDifference, op(ctIntersection, clean(op(ctUnion, sideRaw)), rect), [...road, ...ped]);
  // русла річок нижчі за береги; де дорога перетинає річку без моста, лишається насип
  const rv = near(water).filter(w => w.riv), low = near([...roads.filter(r => r.br < 0), ...foots]);
  const riv = rv.length ? op(ctDifference, op(ctIntersection, clean(op(ctUnion, rv.map(w => orient(I(w.poly))))), rect), buf(low, 2.5)).filter(p => Math.abs(Clipper.Area(p)) > 60 * S * S) : [];
  const ws = near(water).filter(w => !w.riv && !(w.line && w.w > 5 && rv.length)), iceRaw = [...ws.filter(w => w.poly).map(w => orient(I(w.poly))), ...buf(ws.filter(w => w.line).map(w => ({ p: w.line, w: w.w })))];
  let ice = op(ctDifference, op(ctIntersection, clean(op(ctUnion, iceRaw)), rect), [...road, ...ped, ...side, ...riv, ...ws.flatMap(w => w.isl || []).map(p => orient(I(p)))]); // острови — суходіл
  const ex = (a, b) => JS.PolyTreeToExPolygons(op(ctDifference, a, b, true)).map(e => [e.outer, ...e.holes].map(r => r.flatMap(q => [q.X - x0 * S, q.Y - z0 * S]))).filter(e => e[0].length > 5);
  c.road = ex(road, []); c.ped = ex(ped, []); c.side = ex(side, []); c.ice = ex(ice, []); c.riv = ex(riv, []); c.ground = ex(rect, [...road, ...ped, ...side, ...ice, ...riv]);
  c.iceT = ice;
}
const isIce = (x, z) => { for (const w of water) if (w.poly && x > w.bb[0] && x < w.bb[2] && z > w.bb[1] && z < w.bb[3] && inPoly(x, z, w.poly) && !w.isl?.some(p => inPoly(x, z, p))) return true; return false; };

// ---------- осьові лінії для фізики/мініМапи ----------
for (const [key, c] of chunks) {
  const [ix, iz] = key.split('_').map(Number), x0 = ix * CH, z0 = iz * CH;
  for (const r of roads) {
    if (!hit(r.bb, x0, z0, 12)) continue;
    let run = null; const flush = () => { if (run) c.r.push({ p: run, w: r.w, c: r.c, n: r.n }); run = null; };
    for (let i = 1; i < r.p.length; i++) {
      if (hit(bbox([r.p[i - 1], r.p[i]]), x0, z0, 12)) { if (!run) run = [r.p[i - 1]]; run.push(r.p[i]); } else flush();
    }
    flush();
  }
}

// ---------- ліхтарі ----------
const lg = new Grid(20); let nl = 0;
const lampOK = (x, z, m) => { if (!inBounds(x, z)) return false; if (roadGap(x, z) < 0.5 || bldGap(x, z) < 0.9 || inBuilding(x, z)) return false; for (const l of lg.near(x, z, m)) if (Math.hypot(l[0] - x, l[1] - z) < m) return false; return true; };
const putLamp = (x, z, dx, dz, k, y = 0) => { const l = [x, z, dx, dz, k, y]; lg.add(x, z, x, z, l); C(x, z).lamps.push(l); nl++; };
for (const [x, z, dz] of [[1366, 739.3, 1], [1394, 738.3, 1], [1378, 776.8, -1], [1401, 774.2, -1]]) putLamp(x, z, 0, dz, 1); // стоянка біля ОККО
for (const r of [...roads].sort((a, b) => (b.pr - a.pr) || a.c - b.c)) {
  if (r.c === 4) continue;
  const step = r.pk ? (r.w > 5 ? 20 : 27) : r.pr ? 21 : r.c <= 1 ? 27 : r.c === 5 ? 24 : 34, T = r.L[r.L.length - 1]; let side = 1;
  for (let s = step / 2; s < T; s += step) {
    const a = at(r, s), b = at(r, Math.min(T, s + 0.5)), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    if (!r.one || r.c > 1) side = -side;
    const both = r.pr || (r.w > 11 && !r.one) || r.pk && r.w > 5;
    for (const sd of both ? [1, -1] : [side]) {
      if (r.br >= 0) { const b = brOut[r.br], o = r.w / 2 + b.sw - .3, x = a[0] + nx * o * sd, z = a[1] + nz * o * sd; if (inBounds(x, z) && ![...lg.near(x, z, 14)].some(l => Math.hypot(l[0] - x, l[1] - z) < 14) && !brOut.some(q => q !== b && !q.foot && (() => { const e = project(q, x, z); return !e.out && Math.abs(e.lat) < q.w / 2 + .5; })())) { const q = project(b, x, z); putLamp(x, z, -nx * sd, -nz * sd, 0, Math.max(0, b.a[Math.round(q.s / len(b) * (b.a.length - 1))] - H(x, z)) + .1); } continue; }
      const off = r.w / 2 + 1.0, x = a[0] + nx * off * sd, z = a[1] + nz * off * sd;
      if (lampOK(x, z, step * 0.6)) putLamp(x, z, -nx * sd, -nz * sd, r.pk ? 3 : r.pr || r.c === 5 ? 1 : 0);
    }
  }
}
for (const f of foots) { // доріжки парків
  let acc = 20;
  for (let i = 1; i < f.p.length; i++) {
    const [a, b] = [f.p[i - 1], f.p[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (acc < L) { const x = a[0] + (b[0] - a[0]) * acc / L - (b[1] - a[1]) / L * 1.8, z = a[1] + (b[1] - a[1]) * acc / L + (b[0] - a[0]) / L * 1.8; if (parks.some(p => inPoly(x, z, p)) && lampOK(x, z, 28) && !isIce(x, z)) putLamp(x, z, 1, 0, 1); acc += 34; }
    acc -= L;
  }
}

// ---------- дерева ----------
const tg = new Grid(10); let nt = 0;
const tree = (x, z, k, m) => {
  if (!inBounds(x, z) || roadGap(x, z) < 1.1 || bldGap(x, z) < 1.8 || inBuilding(x, z) || isIce(x, z)) return;
  for (const t of tg.near(x, z, m)) if (Math.hypot(t[0] - x, t[1] - z) < m) return;
  for (const l of lg.near(x, z, 2)) if (Math.hypot(l[0] - x, l[1] - z) < 2) return;
  if (k === 1 && Math.hypot(x + 52, z + 17) < 130) k = 0; // біля Ратуші хвойних немає
  if (LOTS.some(p => inPoly(x, z, p))) return; const t = [x, z, k, 0.75 + rnd() * 0.55]; tg.add(x, z, x, z, t); C(x, z).trees.push(t); nt++; return true;
};
if (PK) parkTrees({ park: PK, woods, alleys: roads.filter(r => r.pk), inPoly, bbox, area, tree });
for (const [x, z] of treesRaw) if (!(PK && inPoly(x, z, PK))) tree(x, z, rnd() < .12 ? 1 : 0, 2.5);
for (const p of [...woods, ...parks]) { const b = bbox(p), A = Math.abs(area(p)), n = Math.min(260, A / 95); for (let i = 0; i < n * 1.6; i++) { const x = b[0] + rnd() * (b[2] - b[0]), z = b[1] + rnd() * (b[3] - b[1]); if (inPoly(x, z, p) && !(PK && inPoly(x, z, PK))) tree(x, z, rnd() < .22 ? 1 : 0, 5.5); } }
for (const r of roads) { if (r.c > 3 || r.c === 0 && r.one) continue; const T = r.L[r.L.length - 1]; for (let s = 6; s < T; s += 13) for (const sd of [1, -1]) { if (rnd() < .45) continue; const a = at(r, s + rnd() * 3), b = at(r, Math.min(T, s + 4)), L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .1) continue; const o = (r.w / 2 + 2.9 + rnd() * .8) * sd; tree(a[0] - (b[1] - a[1]) / L * o, a[1] + (b[0] - a[0]) / L * o, 0, 7); } }

// ---------- припарковані авто у дворах і на узбіччях ----------
let nc = 0; const cg = new Grid(10);
for (const r of roads) {
  if (r.c !== 4 && r.c !== 3) continue; const T = r.L[r.L.length - 1];
  for (let s = 8; s < T - 6; s += 6.2) {
    if (rnd() > (r.c === 4 ? 0.2 : 0.1)) continue;
    const sd = rnd() < .5 ? 1 : -1, a = at(r, s), b = at(r, s + 2), L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.8) continue;
    const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, o = (r.w / 2 + 1.35) * sd, x = a[0] - dz * o, z = a[1] + dx * o;
    if (!inBounds(x, z)) continue; let ok = !isIce(x, z);
    for (const e of [-2.2, 0, 2.2]) if (roadGap(x + dx * e, z + dz * e) < 0.95 || bldGap(x + dx * e, z + dz * e) < 1.3 || inBuilding(x + dx * e, z + dz * e)) ok = false;
    for (const g of [tg, lg]) for (const t of g.near(x, z, 3)) if (Math.hypot(t[0] - x, t[1] - z) < 2.9) ok = false;
    for (const t of cg.near(x, z, 6)) if (Math.hypot(t[0] - x, t[1] - z) < 5.4) ok = false;
    if (!ok) continue; const c = [x, z, Math.atan2(dx * (rnd() < .5 ? 1 : -1), dz), Math.floor(rnd() * 8)]; cg.add(x, z, x, z, c); C(x, z).cars.push(c); nc++;
  }
}

// ---------- переходи ----------
const zg = [];
for (const [x, z] of crossings) {
  if (!inBounds(x, z)) continue; let best = null, bd = 1.5; for (const s of rg.near(x, z, 3)) if (s.r.c < 4) { const d = segD(x, z, s); if (d < bd) { bd = d; best = s; } }
  if (!best || zg.some(q => Math.hypot(q[0] - x, q[1] - z) < 5)) continue; zg.push([x, z]);
  const a = Math.atan2(best.x1 - best.x0, best.z1 - best.z0); C(x, z).cross.push([x, z, a, best.r.w]);
}

// ---------- оздоблення озера, вивіски мереж, ялини біля медуніверситету ----------
const put = (x, z, a, k, q) => { if (inBounds(x, z)) (C(x, z).ex ||= []).push([x, z, a, k, q]); };
for (const [x, z, a, k, q] of EXTRA) put(x, z, a * Math.PI / 180, k, q);
const freeAt = (x, z, m) => !inBuilding(x, z) && bldGap(x, z) > m && roadGap(x, z) > .8 && ![...tg.near(x, z, 2)].some(t => Math.hypot(t[0] - x, t[1] - z) < 1.3);
const footGap = (x, z) => { let d = 99; for (const f of foots) if (f.bb[0] < x + 5 && f.bb[2] > x - 5 && f.bb[1] < z + 5 && f.bb[3] > z - 5) for (let i = 1; i < f.p.length; i++) d = Math.min(d, segD(x, z, { x0: f.p[i - 1][0], z0: f.p[i - 1][1], x1: f.p[i][0], z1: f.p[i][1] }) - f.w / 2); return d; };
let nLake = 0, nBench = 0, nEdge = 0; const lakes = water.filter(w => w.poly && /Міське озеро/.test(w.n || ''));
for (const w of lakes) {
  const p = w.poly, sg = Math.sign(area(p)); let acc = 6, k = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[j], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .3) continue; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = uz * sg, nz = -ux * sg; // n — назовні
    const n = Math.max(1, Math.round(L / 10)); for (let q = 0; q < n; q++) { const t = (q + .5) * L / n, x = a[0] + ux * t, z = a[1] + uz * t; if (roadGap(x, z) < .6 || footGap(x, z) < .4) continue; put(x, z, Math.atan2(uz, ux), 6, L / n); nEdge++; }
    while (acc < L) { const o = 2.3, x = a[0] + ux * acc + nx * o, z = a[1] + uz * acc + nz * o; if (inBounds(x, z) && !isIce(x, z) && freeAt(x, z, 1) && footGap(x, z) > .15 && ![...lg.near(x, z, 12)].some(l => Math.hypot(l[0] - x, l[1] - z) < 12)) { putLamp(x, z, -nx, -nz, 1); nLake++; }
      if (k++ % 2) { const e = acc + 6, bx = a[0] + ux * e + nx * 3.4, bz = a[1] + uz * e + nz * 3.4; if (e < L && !isIce(bx, bz) && freeAt(bx, bz, 1.5) && footGap(bx, bz) > .5) { put(bx, bz, Math.atan2(nx, -nz), 5, 0); nBench++; } } acc += 24; }
    acc -= L;
  }
}
const poi = JSON.parse(fs.readFileSync(new URL('data/poi.json', root))).elements, shops = [];
for (const e of poi) { // пірси
  if (e.tags?.man_made !== 'pier') continue; const [x, z] = center(e); let bd = 60, a = null; for (const w of water) if (w.poly && x > w.bb[0] - 40 && x < w.bb[2] + 40 && z > w.bb[1] - 40 && z < w.bb[3] + 40) for (let i = 0, j = w.poly.length - 1; i < w.poly.length; j = i++) { const p = w.poly[j], q = w.poly[i], d = segD(x, z, { x0: p[0], z0: p[1], x1: q[0], z1: q[1] }); if (d < bd) { bd = d; a = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2; } } if (a !== null) put(x, z, a, 2, 14);
}
for (const e of poi) { // фасад, що дивиться на найближчу дорогу
  const t = e.tags || {}, s = SHOPS.find(q => q[0].test(t.name || t.brand || '')); if (!s || !(t.shop)) continue; const [x, z] = center(e); if (!inBounds(x, z) || shops.some(q => q[0] === s[2] && Math.hypot(q[1] - x, q[2] - z) < 60)) continue;
  let best = null, bs = 1e9; const big = e.type === 'way' ? 90 : 34;
  for (const g of bg.near(x, z, big)) { if (g.b.kind >= 10) continue; const L = Math.hypot(g.x1 - g.x0, g.z1 - g.z0); if (L < 4) continue; const ux = (g.x1 - g.x0) / L, uz = (g.z1 - g.z0) / L, T = Math.min(L, 16) / 2, tt = Math.max(T, Math.min(L - T, (x - g.x0) * ux + (z - g.z0) * uz)), mx = g.x0 + ux * tt, mz = g.z0 + uz * tt, ox = mx + uz * 4, oz = mz - ux * 4; if (inBuilding(ox, oz) || roadGap(mx, mz) < .6) continue; const sc = Math.hypot(mx - x, mz - z) + Math.min(40, roadGap(ox, oz, 40)) * .5 - Math.min(L, 14) * .5; if (sc < bs) { bs = sc; best = [mx - ux * T, mz - uz * T, mx + ux * T, mz + uz * T, s[1]]; } }
  shops.push([s[2], x, z]); if (best) { const m = [(best[0] + best[2]) / 2, (best[1] + best[3]) / 2]; if (inBounds(...m)) (C(...m).sg ||= []).push(best); shops[shops.length - 1].push(1); }
}
// усі інші реальні заклади міста
const signs = placeSigns(JSON.parse(fs.readFileSync(new URL('data/poi_all.json', root))).elements, { center, inBounds, inBuilding, roadGap, bg, skip: (x, z, n) => { const s = SHOPS.find(q => q[0].test(n)); return s && shops.some(q => q[3] && q[0] === s[2] && Math.hypot(q[1] - x, q[2] - z) < 60); } });
for (const [u, v] of [[-31, -13], [-31, 12], [-34, -18], [-34, 17]]) { const a = 53.4 * Math.PI / 180, x = -158.6 + u * Math.cos(a) - v * Math.sin(a), z = 124.2 + u * Math.sin(a) + v * Math.cos(a); if (freeAt(x, z, 1.5) && footGap(x, z) > .3) C(x, z).trees.push([x, z, 1, .95]); }
for (const b of outB) if (b.ps?.ps.sg) { // напис на стіні, що дивиться на найближчу вулицю
  const [t, pal, w, h, y] = b.ps.ps.sg; let best = null; b.p.forEach((q, i) => { const a = b.p[(i + b.p.length - 1) % b.p.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < w * .8) return; const mx = (a[0] + q[0]) / 2, mz = (a[1] + q[1]) / 2, nx = (q[1] - a[1]) / L, nz = -(q[0] - a[0]) / L; let g = 99; for (let d = 2; d < 60; d += 4) { const e = roadGap(mx + nx * d, mz + nz * d, 26); if (e < 3) { g = d; break; } } if (inBuilding(mx + nx * 3, mz + nz * 3)) return; const s = g - Math.min(L, 40) * .5; if (!best || s < best.s) best = { s, x: mx + nx * .35, z: mz + nz * .35, a: Math.atan2(nx, nz), L }; }); if (best) { signs.s.push([best.x, best.z, best.a, y, Math.min(w, best.L - .4), h, t, palIndex(pal), 0]); if (b.ps.ps.t === 'm' || b.ps.ps.cl) { const k = 1.35 / .35, dx = best.x + Math.sin(best.a) * (k - 1) * .35 - b.ps.x, dz = best.z + Math.cos(best.a) * (k - 1) * .35 - b.ps.z, c = Math.cos(b.ps.a), s = Math.sin(b.ps.a); signs.s.at(-1)[0] += Math.sin(best.a) * 1; signs.s.at(-1)[1] += Math.cos(best.a) * 1; b.ps = { ...b.ps, ps: { ...b.ps.ps, fr: [+(dx * c + dz * s).toFixed(2), +(-dx * s + dz * c).toFixed(2)] } }; } } }
const objs = placeObjects(JSON.parse(fs.readFileSync(new URL('data/poi_all.json', root))).elements, { center, inBounds, inBuilding, roadGap, bldGap, rg, put, roofs, pal: palIndex, sign: s => signs.s.push(s), onDeck: (x, z) => brOut.some(b => { const q = project(b, x, z); return !q.out && Math.abs(q.lat) < b.w / 2 + b.sw + 1; }) });
{ /* пам'ятна табличка Василеві Парфану біля входу на стометрівку */ const x = -253.1, z = 163.5, a = -2.55; put(x, z, a, 46, 23); objs.clr.push([x, z, 1.2]); for (const [t, y, h] of [['ВАСИЛЬ ПАРФАН', .7, .13], ['1955–2025', .5, .1]]) signs.s.push([x + Math.sin(a) * .14, z - Math.cos(a) * .14, Math.atan2(Math.sin(a), -Math.cos(a)), y, t.length > 10 ? .6 : .36, h, t, palIndex('brown'), 0]); }
if (PK) parkObjects({ C, put, water, roadGap, footGap, clr: objs.clr, marks: objs.marks, inPoly, park: PK, area, tree });
const onDeck = (x, z) => brOut.some(b => { const q = project(b, x, z); return !q.out && Math.abs(q.lat) < b.w / 2 + b.sw + 1; }), towers = []; for (const c of chunks.values()) for (const e of c.ex || []) if (e[3] === 28) towers.push(e);
const fen = placeFences(JSON.parse(fs.readFileSync(new URL('data/geo_extra.json', root))).elements, { X, Z, C, inBounds, inBuilding, roadGap, bldGap, onDeck, under: onDeck, put, towers, lampOK, putLamp, foot: (x, z) => footGap(x, z) < .4,
  near: (x, z) => { let b = null; for (const s of rg.near(x, z, 14)) { const d = segD(x, z, s) - s.r.w / 2; if (!b || d < b.d) { const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = Math.hypot(dx, dz) || 1, sd = Math.sign((x - s.x0) * -dz + (z - s.z0) * dx) || 1; b = { d, v: [dz / L * sd, -dx / L * sd, d] }; } } return b ? b.v : [1, 0, 9]; },
  addCar: (x, z, a, col, poly) => { const fx = Math.sin(a), fz = Math.cos(a); for (const o of [-2.2, 0, 2.2]) { const px = x + fx * o, pz = z + fz * o; if (!inBounds(px, pz) || !inPoly(px, pz, poly) || inBuilding(px, pz) || bldGap(px, pz) < .7 || roadGap(px, pz) < .6 || objs.clr.some(q => Math.hypot(q[0] - px, q[1] - pz) < q[2])) return false; } if ([...cg.near(x, z, 2.4)].some(q => Math.hypot(q[0] - x, q[1] - z) < 2.4)) return false; const c = [x, z, a, col]; cg.add(x, z, x, z, c); C(x, z).cars.push(c); nc++; return true; } }); objs.clr.push(...fen.clr);
for (const [a, b] of placePower(fen.power, towers, { inBounds, clear: (x, z) => !inBuilding(x, z) && bldGap(x, z) > 2.4 && roadGap(x, z) > 2.4 && !onDeck(x, z), add: (x, z) => { put(x, z, 0, 28, 26); objs.clr.push([x, z, 4]); return C(x, z).ex.at(-1); } })) (C((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).pw ||= []).push([a, b]);
towers.forEach(t => { t[2] = +t[2].toFixed(3); });
objs.clr.push([-56.6, -66, 1.5]); /* авто стояло просто на лінії заїзду «Ратуша» */
for (const c of chunks.values()) { // нічого не росте і не стоїть крізь пам'ятки, вивіски й фонтани
  const bad = ([x, z, , , , y]) => !(y > .05) && brOut.some(b => !b.foot && x > b.bb[0] - 12 && x < b.bb[2] + 12 && z > b.bb[1] - 12 && z < b.bb[3] + 12 && (q => !q.out && Math.abs(q.lat) < b.w / 2 + b.sw + 2.5)(project(b, x, z))) || objs.clr.some(o => Math.abs(o[0] - x) < 20 && Math.hypot(o[0] - x, o[1] - z) < o[2]) || EXTRA.some(e => e[3] > 2 && Math.hypot(e[0] - x, e[1] - z) < 10) || [...bg.near(x, z, 6)].some(s => s.b.kind >= 10 && segD(x, z, s) < 4.2) || (Math.hypot(x + 1741.1, z - 1073.6) < 30 && Math.abs((x + 1741.1) * -Math.sin(.9547) + (z - 1073.6) * Math.cos(.9547)) < 3); const rail = t => bad(t) || onRail(t[0], t[1], .6); c.trees = c.trees.filter(t => !rail(t)); c.cars = c.cars.filter(t => !rail(t)); c.lamps = c.lamps.filter(t => !rail(t));
}
// ---------- світлофори, контактна мережа, гірлянди: лише там, де є вільний тротуар або стіна ----------
const posts = [], small = new Grid(10); for (const c of chunks.values()) for (const e of c.ex || []) if (e[3] !== 6 && e[3] !== 2) small.add(e[0], e[1], e[0], e[1], e);
const free = (x, z, r) => roadGap(x, z) >= r && !inBuilding(x, z) && bldGap(x, z) > .3 && ![...lg.near(x, z, 1)].some(l => Math.hypot(l[0] - x, l[1] - z) < .7) && ![...tg.near(x, z, 1.2)].some(t => Math.hypot(t[0] - x, t[1] - z) < 1) && ![...cg.near(x, z, 4)].some(c => { const s = Math.sin(c[2]), k = Math.cos(c[2]), dx = x - c[0], dz = z - c[1]; return Math.abs(dx * s + dz * k) < 2.7 && Math.abs(dx * k - dz * s) < 1.25; }) && ![...small.near(x, z, 3)].some(e => Math.hypot(e[0] - x, e[1] - z) < 1.1) && !objs.clr.some(o => Math.abs(o[0] - x) < o[2] && Math.hypot(o[0] - x, o[1] - z) < o[2]) && !posts.some(p => Math.hypot(p[0] - x, p[1] - z) < 1.2);
for (const s of placeSignals(signals, { roads, inBounds, onDeck, free })) { C(s[0], s[1]).sig.push(s); posts.push(s); }
const wires = placeWires({ roads, names, bg, inBounds, free: (x, z, r) => free(x, z, r) && !onDeck(x, z), gap: roadGap, deck: (r, x, z) => { const b = brOut[r.br], q = project(b, x, z); return Math.max(0, deckOff(b, q.s, x, z)); }, sideOf: r => brOut[r.br].sw - .3 });
for (const p of wires.poles) { (C(p[0], p[1]).po ||= []).push(p); posts.push(p); }
for (const w of wires.lines) { let cur = null, last = null; for (let i = 1; i < w.length; i++) { const a = w[i - 1], b = w[i], c = C((a[0] + b[0]) / 2, (a[2] + b[2]) / 2); if (c !== last) { (c.wl ||= []).push(cur = [a]); last = c; } cur.push(b); } }
for (const [a, b, y] of wires.garlands) (C((a[0] + b[0]) / 2, (a[2] + b[2]) / 2).gl ||= []).push([a, b, y]);
placeCentre({ roads, names, chunks, C, at, roadGap, bldGap, inBuilding, inBounds, crossings, posts });
console.log({ lakeLamps: nLake, benches: nBench, edge: nEdge, shops: shops.length, signs: shops.filter(s => s[3]).length, landmarks: outB.filter(b => b.lm).length, piers: [...chunks.values()].flatMap(c => c.ex || []).filter(e => e[3] === 2).length });

// ---------- запис ----------
const dir = new URL('public/city/', root); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
let total = 0;
for (const b of outB) C(b.cx, b.cz).b.push(b);
/* стіни, що заходять у сусідні квадрати карти: інакше на межі крізь будинок можна проїхати */
let nx = 0; for (const b of outB) { const h = ck(b.cx, b.cz), t = new Set(); for (const s of b.col) { t.clear(); const L = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.ceil(L / 4) || 1; for (let k = 0; k <= n; k++) for (const [i, j] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) t.add(ck(s[0] + (s[2] - s[0]) * k / n + i, s[1] + (s[3] - s[1]) * k / n + j)); for (const k of t) if (k !== h && chunks.has(k)) { (chunks.get(k).xs ||= []).push(s); nx++; } } } console.log('стін на межах квадратів', nx);
const list = [];
for (const [key, c] of chunks) {
  const [ix, iz] = key.split('_').map(Number), x0 = ix * CH, z0 = iz * CH;
  const cm = a => a.flatMap(q => [Math.round((q[0] - x0) * 100), Math.round((q[1] - z0) * 100)]);
  const P = (q, ...r) => [Math.round((q[0] - x0) * 100), Math.round((q[1] - z0) * 100), ...r];
  const o = {
    b: c.b.map(b => [cm(b.p), +b.h.toFixed(2), b.lv, b.st === 7 ? 70 + b.zk : b.st, b.kind, b.pr, b.roof, b.seed, b.shop, b.col.map(s => s.map((v, i) => Math.round((v - (i % 2 ? z0 : x0)) * 100))).flat(), ...(b.ps ? [[...P([b.ps.x, b.ps.z]), +b.ps.a.toFixed(4), (({ nm, a, sg, ...q }) => q)(b.ps.ps)]] : b.lm ? [[...P([b.lm[1], b.lm[2]]), +(b.lm[3] * Math.PI / 180).toFixed(4)]] : b.se || b.cw ? [0, b.se ? [...b.se] : 0, ...(b.cw ? [b.cw] : [])] : [])]),
    ...(c.xs ? { xs: c.xs.flatMap(s => [...P([s[0], s[1]]), ...P([s[2], s[3]])]) } : {}), ...(c.sg ? { sg: c.sg.map(s => [...P([s[0], s[1]]), ...P([s[2], s[3]]), s[4]]) } : {}), ...(c.ex ? { ex: c.ex.map(e => P(e, +e[2].toFixed(3), e[3], +e[4].toFixed(2))) } : {}),
    road: c.road, side: c.side, ped: c.ped, ice: c.ice, ...(c.riv.length ? { riv: c.riv } : {}), ground: c.ground,
    r: c.r.map(r => [cm(r.p), +r.w.toFixed(1), r.c, r.n]),
    d: c.d.map(d => [cm(d.p), +d.w.toFixed(1), d.c, d.one, d.l, +d.s.toFixed(1), d.f, d.pre ? P(d.pre) : 0, d.post ? P(d.post) : 0, d.br ?? -1]),
    lamps: c.lamps.map(l => P(l, +l[2].toFixed(2), +l[3].toFixed(2), l[4], +l[5].toFixed(2))), trees: c.trees.map(t => P(t, t[2], +t[3].toFixed(2))),
    cross: c.cross.map(t => P(t, +t[2].toFixed(3), t[3])), sig: c.sig.map(t => P(t, +t[2].toFixed(3), 0)), cars: c.cars.map(t => P(t, +t[2].toFixed(3), t[3])),
  };
  if (c.kn) o.kn = c.kn.map(q => P(q, +q[2].toFixed(3), q[3])); const P3 = q => [...P([q[0], q[2]]).slice(0, 1), Math.round(q[1] * 100), ...P([q[0], q[2]]).slice(1)]; if (c.po) o.po = c.po.map(q => P(q, +q[2].toFixed(2), +q[3].toFixed(2))); if (c.wl) o.wl = c.wl.map(w => w.flatMap(P3)); if (c.gl) o.gl = c.gl.map(g => [...P3(g[0]), ...P3(g[1]), Math.round(g[2] * 100)]);
  if (c.fn) o.fn = c.fn.map(f => [...P(f[0]), ...P(f[1]), f[2], f[3]]); if (c.pw) o.pw = c.pw.map(f => [...P(f[0], +f[0][2].toFixed(3)), ...P(f[1], +f[1][2].toFixed(3))]);
  const s = JSON.stringify(o); total += s.length; fs.writeFileSync(new URL(key + '.json', dir), s); list.push(key);
}
const map = roads.filter(r => r.c !== 4 || r.L[r.L.length - 1] > 60).map(r => [r.p.flatMap(q => [Math.round(q[0]), Math.round(q[1])]), r.c, r.n]);
const wmap = water.filter(w => w.poly && Math.abs(area(w.poly)) > 800).map(w => w.poly.flatMap(q => [Math.round(q[0]), Math.round(q[1])]));
const spots = {}; for (const w of water) if (w.poly && /озеро/i.test(w.n || '')) spots[w.n] = [w.bb, Math.abs(area(w.poly))];
const places = [...outB.filter(b => b.ps?.ps.nm).map(b => ({ n: b.ps.ps.nm, x: Math.round(b.ps.x), z: Math.round(b.ps.z), p: b.p.flatMap(q => [Math.round(q[0]), Math.round(q[1])]) })), ...outB.filter(b => b.lm?.[4]).map(b => ({ n: b.lm[4], x: Math.round(b.lm[1]), z: Math.round(b.lm[2]), p: b.p.flatMap(q => [Math.round(q[0]), Math.round(q[1])]) })), ...PLACES.map(([n, x, z]) => ({ n, x, z }))];
// старт біля пам'ятки: точка на дорозі, з якої її видно попереду
const VIEW = [[88299213, 'Ратуша', 40], [153062320, 'Надія', 60], [3223387, 'Драмтеатр', 60, -1.571], [41046900, 'Білий дім', 70], [2093892, 'Медуніверситет', 40, 3.1416], [133321875, 'Ринок', 60], [221801657, 'Nadiya Palace', 35], [135210961, 'Вокзал', 60, 1.571], [135211015, 'Сільпо на Мазепи', 60]], spotsOut = [];
const cross2 = (a, b, s) => { const dx = b[0] - a[0], dz = b[1] - a[1], ex = s.x1 - s.x0, ez = s.z1 - s.z0, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return false; const t = ((s.x0 - a[0]) * ez - (s.z0 - a[1]) * ex) / den, u = ((s.x0 - a[0]) * dz - (s.z0 - a[1]) * dx) / den; return t > 0 && t < .999 && u >= 0 && u <= 1; };
for (const [id, n, D, front] of VIEW) {
  const [, lx, lz] = LM[id], T = outB.find(b => b.lm === LM[id]), segs = [...bg.near(lx, lz, 190)].filter(s => s.b !== T && !(id === 153062320 && s.b.lm === LM[1103143293])); let best = null, bs = -1e9;
  for (const r of roads) { if (r.c > 4 || r.L[r.L.length - 1] < 25) continue; const end = r.L[r.L.length - 1]; for (let s = 6; s < end - 6; s += 6) { const a = at(r, s), d = Math.hypot(a[0] - lx, a[1] - lz); if (d < 30 || d > 170 || inBuilding(...a)) continue; const b = at(r, s + 3), L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .5) continue; let ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, c = (ux * (lx - a[0]) + uz * (lz - a[1])) / d; if (c < 0) { if (r.one) continue; ux = -ux; uz = -uz; c = -c; } if (c < (front === undefined ? .86 : .78)) continue; if (front !== undefined) { const q = LM[id][3] * Math.PI / 180 + front; if ((a[0] - lx) * Math.cos(q) + (a[1] - lz) * Math.sin(q) < d * .5) continue; }
    let vis = 0; for (const q of [...T.p, [lx, lz]]) { const m = [q[0] + (lx - q[0]) * .06, q[1] + (lz - q[1]) * .06]; if (!segs.some(g => cross2(a, m, g))) vis++; } vis /= T.p.length + 1; let trees = 0; for (const t of tg.near(a[0] + ux * d * .4, a[1] + uz * d * .4, d * .4)) if (segD(t[0], t[1], { x0: a[0], z0: a[1], x1: lx, z1: lz }) < 3) trees++;
    const sc = vis * 6 + c * 4 - Math.abs(d - D * 1.35) / 30 - trees * .12 - (r.c === 4 ? 1 : 0); if (sc > bs) { bs = sc; best = [n, +a[0].toFixed(1), +a[1].toFixed(1), +Math.atan2(ux, uz).toFixed(3)]; best.d = d | 0; best.vis = vis.toFixed(2); } } }
  if (best) { spotsOut.push([...best]); console.log('старт', best); }
}
places.push(...objs.marks); if (PK) spotsOut.push(['Ялинка в парку', -1129.5, 1181.8, -.734]);
fs.writeFileSync(new URL('signs.json', dir), JSON.stringify({ pal: signs.pal, s: signs.s.map(s => [+s[0].toFixed(2), +s[1].toFixed(2), +s[2].toFixed(3), +s[3].toFixed(2), +s[4].toFixed(2), s[5], s[6], s[7], s[8]]) }));
fs.writeFileSync(new URL('traffic.json', dir), JSON.stringify(trafficGraph(roads, signals, MIN, MAX)));
/* де стрижуть: поруч у барбершопі меню знижка */ fs.writeFileSync(new URL('barbers.json', dir), JSON.stringify(signs.hair));
fs.writeFileSync(new URL('years.json', dir), JSON.stringify(yearsIndex(buildings, inBounds)));
fs.writeFileSync(new URL('addr.json', dir), JSON.stringify(addressIndex([...raw.elements, ...JSON.parse(fs.readFileSync(new URL('data/poi_all.json', root))).elements.filter(e => e.type === 'node')], roads, names, { center, inBounds })));
fs.writeFileSync(new URL('index.json', dir), JSON.stringify({ /* сітка подарунків рахується від старої межі: знайдене гравцями не губиться */ gifts: placeGifts(map, MIN, [2450, 2500]), exits: findExits(roads, MIN, MAX, names), size: CH, chunks: list, names, map, water: wmap, min: MIN, max: MAX, places, xmas: { main: XMAS, pixel: PIXEL }, train: globalThis.TRAIN, shops: shops.map(s => [s[0], Math.round(s[1]), Math.round(s[2])]), spots: spotsOut, terrain, bridges: brOut.map(({ L, bb, ...b }) => b) }));
console.log({ chunks: list.length, MB: (total / 1e6).toFixed(1), buildings: outB.length, ribbons, lamps: nl, trees: nt, cars: nc, cross: zg.length, spots });
