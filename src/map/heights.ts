// Висоти без three.js: спільне для гри, воркера й tools/preprocess.mjs. Тут же — мости.
export interface Terrain { x0: number; z0: number; c: number; n: number; base: number; h: number[] }
let T: Terrain | null = null;
export const setHeights = (t: Terrain) => { T = t; };
/** висота землі, м (кусково-лінійна, та сама формула, що й у шейдері) */
export function H(x: number, z: number) {
  if (!T) return 0; const n = T.n, u = Math.max(0, Math.min(n - 1.001, (x - T.x0) / T.c)), v = Math.max(0, Math.min(n - 1.001, (z - T.z0) / T.c)), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * n + i, h = T.h, a = h[k], d = h[k + n + 1];
  return (f > g ? a + f * (h[k + 1] - a) + g * (d - h[k + 1]) : a + g * (h[k + n] - a) + f * (d - h[k + n])) / 100;
}
/** міст: вісь, ширина проїзду w, тротуари sw, абсолютна висота полотна a кожні DS м; foot — лише пішохідний; e — [початок, кінець] сходять на землю */
export interface Bridge { p: number[]; w: number; sw: number; a: number[]; foot: 0 | 1; e: [number, number]; n: string; /** ділянки (м), де під мостом щось проходить: там без опор */ u: [number, number][]; L?: number[]; bb?: number[] }
export const DS = 5;
export function prepBridge(b: Bridge) { const p = b.p; b.L = [0]; b.bb = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 2) { if (i) b.L.push(b.L.at(-1)! + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); b.bb = [Math.min(b.bb[0], p[i]), Math.min(b.bb[1], p[i + 1]), Math.max(b.bb[2], p[i]), Math.max(b.bb[3], p[i + 1])]; } return b; }
export const len = (b: Bridge) => b.L!.at(-1)!;
/** проєкція на вісь: s уздовж, lat убік (праворуч +), out — за торцем */
export function project(b: Bridge, x: number, z: number) {
  let bd = 1e9, s = 0, lat = 0, out = false, ux = 0, uz = 0; const p = b.p, n = p.length / 2;
  for (let i = 1; i < n; i++) { const ax = p[i * 2 - 2], az = p[i * 2 - 1], dx = p[i * 2] - ax, dz = p[i * 2 + 1] - az, l = Math.hypot(dx, dz) || 1, r = ((x - ax) * dx + (z - az) * dz) / l, t = Math.max(0, Math.min(l, r)), d = Math.hypot(x - ax - dx / l * t, z - az - dz / l * t); if (d < bd) { bd = d; s = b.L![i - 1] + t; ux = dx / l; uz = dz / l; lat = (z - az) * ux - (x - ax) * uz; out = i === 1 && r < 0 || i === n - 1 && r > l; } }
  return { s, lat, out, ux, uz };
}
/** абсолютна висота полотна в точці s */
export const deckAbs = (b: Bridge, s: number) => { const u = Math.max(0, Math.min(b.a.length - 1.001, s / len(b) * (b.a.length - 1))), i = u | 0; return b.a[i] + (b.a[i + 1] - b.a[i]) * (u - i); };
/** висота полотна над землею під ним */
export const deckOff = (b: Bridge, s: number, x: number, z: number) => deckAbs(b, s) - H(x, z);
/** точка на осі: [x, z, напрямок] */
export function along(b: Bridge, s: number): [number, number, number, number] { let i = 1; while (i < b.L!.length - 1 && b.L![i] < s) i++; const k = (s - b.L![i - 1]) / (b.L![i] - b.L![i - 1] || 1), p = b.p, x0 = p[i * 2 - 2], z0 = p[i * 2 - 1], dx = p[i * 2] - x0, dz = p[i * 2 + 1] - z0, l = Math.hypot(dx, dz) || 1; return [x0 + dx * k, z0 + dz * k, dx / l, dz / l]; }
/** міст для авто, на чиєму полотні лежить точка */
export function deckAt(bs: Bridge[], x: number, z: number, m = 0) { let best: { b: Bridge; s: number; lat: number; ux: number; uz: number; y: number } | null = null, bd = 1e9; for (const b of bs) { if (b.foot) continue; const h = b.w / 2 + b.sw + m, q = b.bb!; if (x < q[0] - h || x > q[2] + h || z < q[1] - h || z > q[3] + h) continue; const r = project(b, x, z), d = Math.abs(r.lat); if (r.out || d > h || d >= bd) continue; bd = d; best = { b, s: r.s, lat: r.lat, ux: r.ux, uz: r.uz, y: deckOff(b, r.s, x, z) }; } return best; }
