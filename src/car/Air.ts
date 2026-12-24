// Трампліни й політ. Поки рампи поруч немає, цей код не працює зовсім: звичайна їзда лишається такою, як була.
import type { DriftPhysics } from './DriftPhysics';
import { TRACK, ZF, ZR } from './CarModel';

/** снігова рампа: точка заїзду, напрям, довжина, ширина й висота на зрізі, м */
export interface Ramp { x: number; z: number; h: number; L: number; W: number; H: number; segs: number[][]; on: boolean }
export const SHOULDER = 1.5; const BASE = ZF - ZR, clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
/** профіль уздовж рампи: заїзд м'який, на зрізі найкрутіше */ export const rise = (k: number) => k ** 1.6;
/** рампа та стіни, які не дають в'їхати в неї ззаду чи збоку */
export function ramp(x: number, z: number, h: number, L: number, W: number, H: number): Ramp {
  const s = Math.sin(h), c = Math.cos(h), P = (u: number, v: number) => [x + s * u + c * v, z + c * u - s * v], e = W / 2 + SHOULDER * .6, a = P(L + .3, -e), b = P(L + .3, e), d = P(L * .55, -e), f = P(L * .55, e); return { x, z, h, L, W, H, on: false, segs: [[...a, ...b], [...d, ...a], [...f, ...b]] };
}
/** висота снігу рампи над землею в точці */
export function rampY(R: Ramp[], x: number, z: number) {
  let y = 0; for (const r of R) { const dx = x - r.x, dz = z - r.z, s = Math.sin(r.h), c = Math.cos(r.h), u = dx * s + dz * c; if (u <= 0 || u > r.L) continue; const v = Math.abs(dx * c - dz * s) - r.W / 2; if (v > SHOULDER) continue; const e = v > 0 ? 1 - v / SHOULDER : 1; y = Math.max(y, r.H * rise(u / r.L) * e * e * (3 - 2 * e)); } return y;
}
/** крок висоти: рампа під колесами, відрив, політ, приземлення. y — висота снігу під колесами: перед +, перед −, зад +, зад − */
export function fly(p: DriftPhysics, y: number[], dt: number) {
  const g = (y[0] + y[1] + y[2] + y[3]) / 4, P = Math.atan2((y[0] + y[1] - y[2] - y[3]) / 2, BASE), R = Math.atan2((y[0] + y[2] - y[1] - y[3]) / 2, TRACK * 2);
  if (p.over > 0) { // на даху: полежали, подумали, перевернулись назад
    p.over -= dt; p.vx *= .965; p.vz *= .965; p.r *= .95; const back = p.over < .55, S = p.lean < 0 ? -1 : 1; p.nose *= .85; if (!back) { p.lean += (S * Math.PI - p.lean) * .16; p.up += (1.36 - p.up) * .2; } else { const k = clamp(p.over / .55, 0, 1); p.lean = S * Math.PI * k * k * (3 - 2 * k); p.up = 1.36 * k + Math.sin(k * Math.PI) * .7; } if (p.over <= 0) { p.over = 0; p.up = p.nose = p.lean = p.vUp = 0; p.air = false; } return;
  }
  if (!p.air) {
    if (!g && !p.up && !p.nose && !p.lean) { p.vUp = 0; return; } p.sit = Math.max(0, p.sit - dt);
    if (g >= p.up - .004 || p.sit > 0) { // колеса на снігу
      const n = g >= p.up ? g : p.up + (g - p.up) * .3; p.vUp += (clamp((n - p.up) / dt, -3, 14) - p.vUp) * .5; p.up = n < .002 ? 0 : n; const o = p.lean; p.nose += (P - p.nose) * .35; p.lean += (R - p.lean) * .3; p.wL = p.wL * .6 + (p.lean - o) / dt * .4; if (!g && Math.abs(p.nose) < .002) p.nose = 0; if (!g && Math.abs(p.lean) < .002) p.lean = 0;
      if (g > 0) { const a = 9.81 * Math.sin(p.nose) * dt; p.vx -= Math.sin(p.heading) * a; p.vz -= Math.cos(p.heading) * a; } return;
    }
    p.air = true; p.airT = 0; p.wL = clamp(p.wL, -1.3, 1.3); /* перед уже в повітрі, а зад ще на рампі: ніс іде вниз, на малій швидкості швидше */ p.wN = y[2] + y[3] > .05 ? -Math.min(1.2, 4.9 / Math.max(1, p.speed)) : -p.nose / Math.max(.25, Math.sqrt(2 * Math.max(0, p.up) / 9.81));
  }
  p.airT += dt; p.vUp -= 9.81 * dt; p.up += p.vUp * dt; p.wN += ((p.throttle > .5 ? .18 : 0) - (p.brakeIn > .4 ? .55 : 0)) * dt; p.nose += p.wN * dt; p.lean += p.wL * dt;
  const sn = Math.sin(p.nose), sl = Math.sin(p.lean); let hit = -9, push = 0; for (let i = 0; i < 4; i++) { const w = p.up + sn * (i < 2 ? ZF : ZR) + sl * (i % 2 ? -TRACK : TRACK), d = y[i] - w; if (d <= 0) continue; if (i > 1 && y[i] > .05 && p.airT < .5) push = Math.max(push, d); else hit = Math.max(hit, d); }
  if (push) p.up += push * .5; if (hit < 0) return;
  p.air = false; p.land = Math.max(.01, -p.vUp); p.landN = p.nose; p.landL = p.lean; p.sit = .3; p.vUp = 0;
  if (Math.abs(p.lean) > .85 || Math.abs(p.nose) > .95) { p.over = 1.9; p.vx *= .55; p.vz *= .55; return; }
  const k = 1 - clamp(p.land * .007 + Math.max(0, Math.abs(p.nose) - .08) * .45, 0, .45); p.vx *= k; p.vz *= k;
}
