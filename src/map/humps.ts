// Сталі підйоми бруківки поперек вулиці: рівна середина й два похилі з'їзди. Модель — kind 90 у places3.ts, тут лише висота для коліс.
/** центр, напрям проїзду, пів довжини, довжина з'їзду, висота, пів ширини */
export interface Hump { x: number; z: number; h: number; L: number; E: number; H: number; W: number }
export const HUMPS: Hump[] = [{ x: -548, z: 543.6, h: Math.PI / 2 - .559, L: 5.6, E: 1.3, H: .11, W: 4.3 }];
/** чи є підйом поруч: далі нічого не рахується */
export const humpNear = (x: number, z: number) => HUMPS.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < 196);
export function humpY(x: number, z: number) {
  let y = 0; for (const q of HUMPS) { const dx = x - q.x, dz = z - q.z, s = Math.sin(q.h), c = Math.cos(q.h), u = Math.abs(dx * s + dz * c), v = Math.abs(dx * c - dz * s); if (u >= q.L || v > q.W) continue; const k = Math.min(1, (q.L - u) / q.E); y = Math.max(y, q.H * k * k * (3 - 2 * k)); } return y;
}
