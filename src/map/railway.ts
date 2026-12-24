// Головна колія крізь місто з півночі на південь: зшита з відрізків OSM railway=rail, usage=main, через станцію. Нею їздить потяг (game/Rail.ts), а tools/preprocess.mjs не ставить на неї нерухомих вагонів і дерев.
// Де колія йде над вулицею чи річкою, вона піднята: насип, підпірні стіни, міст. Файл без three.js: його читає і збірка карти.
export const LINE = [183.4, -2937.6, 193, -2899.4, 202.9, -2853.9, 237.2, -2673.4, 256.9, -2592.7, 279.5, -2513.6, 289, -2488.4, 305.1, -2454.8, 318.7, -2416.7, 380.4, -2232.6, 408, -2152.6, 413, -2140, 437.8, -2055.2, 443.3, -2017.2, 510.8, -1789.9, 576.4, -1549.4, 741.7, -965.5, 747.9, -945.4, 785.2, -809.7, 829.5, -653.5, 856.8, -550.2, 924.6, -305.5, 1015.1, 16.3, 1056.2, 153.9, 1098.3, 312.4, 1120.7, 389.3, 1146.3, 468.8, 1198.9, 656.6, 1211.6, 703.9, 1242.3, 811.9, 1270.6, 918.1, 1296.1, 1025.6, 1326, 1173.6, 1342.8, 1274.6, 1356.2, 1360.2, 1376.7, 1510.7, 1386.9, 1610, 1400.9, 1810.2, 1402.3, 1838.7, 1411.8, 1962.3, 1415.3, 2001.9, 1422.8, 2061, 1430.7, 2109.4, 1439.7, 2156.5, 1460.5, 2239.1, 1487, 2325.5, 1504.9, 2376.4, 1524.5, 2427.2, 1553.1, 2498.2, 1584.2, 2569.1, 1607.9, 2613.7, 1632.2, 2653.7, 1658.4, 2693.5, 1702.2, 2755, 1748.4, 2816.1];
const N = LINE.length / 2, L = [0]; for (let i = 1; i < N; i++) L.push(L[i - 1] + Math.hypot(LINE[i * 2] - LINE[i * 2 - 2], LINE[i * 2 + 1] - LINE[i * 2 - 1]));
export const RLEN = L[N - 1], STATION = 2800;
/** підняті ділянки. a–b — рівна частина, r — довжина підйому, h — висота над землею, w — від осі колії до країв (праворуч на південь — від'ємне), tr — осі колій; gap — отвір над вулицею: [відстань, половина, скіс]; abs — рівна лінія між берегами замість сталої висоти, pier — опори */
export interface Up { a: number; b: number; r: number; h: number; w: [number, number]; tr: number[]; gap: [number, number, number][]; abs?: [number, number]; /** під мостом западина: колія лишається рівною */ dip?: 1; span?: [number, number] }
export const UPS: Up[] = [
  { a: 480, b: 808, r: 0, h: 0, w: [-2.6, 2.6], tr: [0], gap: [], abs: [480, 808], span: [540, 734] }, /* міст через Бистрицю */
  { a: 1425, b: 1477, r: 105, h: 4.5, w: [-2.6, 6.9], tr: [0, 4.2], gap: [[1451.6, 7, -.15]] }, /* над вулицею Героїв Херсона */
  { a: 2334, b: 2388, r: 78, h: 3.2, dip: 1, w: [-2.7, 13], tr: [0, 4.6, 10.4], gap: [[2361.5, 9.6, -.43]] }, /* над Вовчинецькою */
];
/** переїзди на рівні землі: відстань, назва */
export const CROSS: [number, string][] = [[821.1, 'Надрічна'], [4940.3, 'Івана Макуха']];
/** точка на колії: x, z, напрямок на південь */
export function railAt(s: number): [number, number, number] { let a = 1, b = N - 1; while (a < b) { const m = a + b >> 1; if (L[m] < s) a = m + 1; else b = m; } const i = a * 2, k = (s - L[a - 1]) / (L[a] - L[a - 1]), dx = LINE[i] - LINE[i - 2], dz = LINE[i + 1] - LINE[i - 1]; return [LINE[i - 2] + dx * k, LINE[i - 1] + dz * k, Math.atan2(dx, dz)]; }
/** найближча точка колії: [відстань уздовж, відстань убік зі знаком] */
export function railNear(x: number, z: number): [number, number] { let d = 1e18, s = 0, v = 0; for (let i = 1; i < N; i++) { const ax = LINE[i * 2 - 2], az = LINE[i * 2 - 1], dx = LINE[i * 2] - ax, dz = LINE[i * 2 + 1] - az, l = L[i] - L[i - 1], t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), q = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2; if (q < d) { d = q; s = L[i - 1] + l * t; v = Math.sqrt(q) * Math.sign((x - ax) * dz - (z - az) * dx); } } return [s, v]; }
const sm = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
/** висота колії над землею; H — рельєф */
export function railUp(s: number, H: (x: number, z: number) => number): number { for (const u of UPS) { if (s < u.a - u.r || s > u.b + u.r) continue; if (u.abs) { const [a, b] = u.abs, A = railAt(a), B = railAt(b), P = railAt(s), k = (s - a) / (b - a); return Math.max(0, (H(A[0], A[1]) * (1 - k) + H(B[0], B[1]) * k - H(P[0], P[1])) * sm((s - a) / 40) * sm((b - s) / 40)); } return u.h * sm((s - u.a) / u.r + 1) * sm((u.b - s) / u.r + 1) + (u.dip ? railBase(u, s, H) : 0); } return 0; }
/** на скільки ґрунт під колією нижчий за рівну лінію між кінцями насипу */
export function railBase(u: Up, s: number, H: (x: number, z: number) => number): number { const a = u.a - u.r, b = u.b + u.r, A = railAt(a), B = railAt(b), P = railAt(s), k = (s - a) / (b - a); return H(A[0], A[1]) * (1 - k) + H(B[0], B[1]) * k - H(P[0], P[1]); }
/** чи стоїть точка на насипі або впритул до колії */
export function onRail(x: number, z: number, m = 0): boolean { const [s, v] = railNear(x, z), u = UPS.find(q => s > q.a - q.r && s < q.b + q.r); return u ? v > u.w[0] - m && v < u.w[1] + m : Math.abs(v) < 2 + m; }
