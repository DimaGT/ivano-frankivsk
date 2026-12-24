// Зведення по фізиці: чи можна тримати занос людською реакцією, і чи не тримається він сам. node tools/tune-drift.ts
import { ASSIST, DriftPhysics, params } from '../src/car/DriftPhysics.ts';
const D = 57.3, A = { mu: 1, drag: 0, kind: 0 }, S = { mu: .76, drag: .45, kind: 1 };
const MOD: Record<string, number> = {}; for (const a of process.argv.slice(2)) { const [k, v] = a.split('='); if (k.startsWith('mod.')) MOD[k.slice(4)] = +v; else if (k.includes('.')) { const [i, q] = k.split('.'); (ASSIST as any)[i][q] = +v; } else (params as any)[k] = +v; }
const mk = (lv: number, v0: number) => { const c = new DriftPhysics(); Object.assign(c.mod, MOD); c.assist = lv; c.reset(0, 0, 0); c.vz = v0; c.u = c.speed = v0; c.gear = 2; c.wheelW = v0 / .345; return c; };
function drive(lv: number, want: number, lagT: number, v0: number, sf = A, hb = .32, flip = 0) { // «водій» із затримкою lagT; flip — перекладка кожні flip с
  const c = mk(lv, v0), q: number[][] = [], lag = Math.round(lagT * 60); let st = 0, ok = 0, n = 0, spin = 0, V = 0, bs = 0, b2 = 0, dir = 1, sw = 0, ent = 0; const T = 12;
  for (let i = 0; i < T * 60; i++) { const t = i / 60; if (flip && t > 2 && Math.floor(t / flip) % 2 !== sw) { sw ^= 1; dir = -dir; ent = t; }
    q.push([-c.slip * D, c.r]); const at = (k: number) => q[Math.max(0, q.length - 1 - lag - k)][0] * dir, b = at(0), r = (b - at(6)) / 6 * 60 / D; let k = 1, g = 1; const enter = t < .15 + hb;
    if (!enter) { const e = want - b - r * 14; k = e > 6 ? 1 : e < -6 ? -1 : 0; g = b > want + 10 ? .25 : 1; }
    st += Math.max(-.11, Math.min(.11, k - st)); c.step({ steer: st * dir, throttle: g, brake: 0, handbrake: t > .15 && enter }, sf, sf, null);
    const B = -c.slip * D * dir; if (Math.abs(B) > 95) spin++; if (t > 1.2 && t - ent > 1.2) { n++; if (Math.abs(B - want) < 13) ok++; V += c.speed * 3.6; bs += B; b2 += B * B; } }
  const m = bs / n; return `${(ok / n * 100).toFixed(0).padStart(3)}% кут ${m.toFixed(0).padStart(3)}±${Math.sqrt(Math.max(0, b2 / n - m * m)).toFixed(0).padEnd(2)} ${(V / n).toFixed(0).padStart(3)}км/г${spin ? ' РОЗВОРОТ' : ''}`;
}
const peak = (lv: number, v0: number, f: (t: number) => any, T = 5) => { const c = mk(lv, v0); let mx = 0, still = 0, prev = 0, hold = 0; for (let i = 0; i < T * 60; i++) { c.step({ steer: 0, throttle: 0, brake: 0, handbrake: false, ...f(i / 60) }, A, A, null); const b = -c.slip * D; mx = Math.max(mx, Math.abs(b)); if (i > 90 && Math.abs(b) > 18 && Math.abs(b - prev) < .1) still++; if (Math.abs(b) > 15) hold++; prev = b; } return `пік ${mx.toFixed(0).padStart(3)}° у заносі ${(hold / 60).toFixed(1)}с «завмер» ${(still / 60).toFixed(1)}с кінець ${(-c.slip * D).toFixed(0)}° ${(c.speed * 3.6).toFixed(0)}км/г`; };
ASSIST.forEach((a, lv) => { console.log('\n== ' + a.n);
  for (const [n, w, l, v, s, f] of [['30° р=0.15', 30, .15, 18, A, 0], ['30° р=0.22', 30, .22, 18, A, 0], ['45° р=0.18', 45, .18, 18, A, 0], ['30° 90км/г', 30, .18, 25, A, 0], ['сніг 30°', 30, .18, 17, S, 0], ['перекладки 28°', 28, .16, 19, A, 3]] as any) console.log(n.padEnd(16), drive(lv, w, l, v, s, .32, f));
  console.log('газ+кермо тримати '.padEnd(24), peak(lv, 14, () => ({ steer: 1, throttle: 1 }))); console.log('ручник і відпустити'.padEnd(24), peak(lv, 20, t => ({ steer: t < .5 ? 1 : 0, throttle: t > .45 ? 1 : 0, handbrake: t > .1 && t < .42 }))); console.log('скид газу в дузі'.padEnd(24), peak(lv, 22, t => ({ steer: .5, throttle: t < .8 ? .6 : 0 }))); console.log('удар зчепленням'.padEnd(24), peak(lv, 16, t => ({ steer: t < .9 ? .8 : 0, throttle: 1, clutch: t > .3 && t < .5 }))); });
