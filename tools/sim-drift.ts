// Перевірка фізики без браузера: node tools/sim-drift.ts [рівень 0–3]
import { DriftPhysics } from '../src/car/DriftPhysics.ts';
const A = { mu: 1.0, drag: 0, kind: 0 }, S = { mu: .72, drag: .5, kind: 1 }, I = { mu: .4, drag: 0, kind: 2 };
const D = 57.3, LV = process.argv[2] === undefined ? 2 : +process.argv[2], only = process.argv[3];
function run(name: string, sec: number, f: (t: number, c: DriftPhysics) => any, surf = A, v0 = 0, every = .5) {
  if (only && !name.includes(only)) return;
  const c = new DriftPhysics(); c.assist = LV; c.reset(0, 0, 0); c.vz = v0; c.u = c.speed = v0; c.gear = v0 > 10 ? 2 : 1; c.wheelW = v0 / .345; console.log('\n# ' + name);
  for (let i = 0; i < sec * 60; i++) { const t = i / 60; c.step({ throttle: 0, brake: 0, steer: 0, handbrake: false, ...f(t, c) }, surf, surf, null);
    if (i % Math.round(every * 60) === 0) console.log(`t=${t.toFixed(1)} V=${(c.speed * 3.6).toFixed(0)} beta=${(c.slip * D).toFixed(0)} r=${c.r.toFixed(2)} st=${(c.steer * D).toFixed(0)} g${c.gear} ${c.rpm.toFixed(0)} whl=${(c.wheelW * .345 * 3.6).toFixed(0)} ay=${(c.ay / 9.81).toFixed(2)} pos=${c.x.toFixed(0)},${c.z.toFixed(0)} hd=${(c.heading * D).toFixed(0)}`); }
}
/** «водій»: реакція 0,18 с, клавіші (кермо набирає 5/с), тримає кут газом і контркермом */
function driver(want: number, dir = 1, enter = .7, lag = 11) {
  const q: number[][] = []; let st = 0; return (t: number, c: DriftPhysics) => {
    q.push([Math.abs(c.slip) * D * (Math.sign(-c.slip) === dir || !c.slip ? 1 : -1), c.r * dir]); const [b, r] = q[Math.max(0, q.length - lag)];
    let k = t < enter ? 1 : 0, gas = 1; if (t >= enter) { const e = want - b - r * 9; k = e > 7 ? 1 : e < -9 ? -1 : 0; gas = b > want + 9 ? .0 : 1; }
    st += Math.max(-.12, Math.min(.12, k - st)); return { steer: st * dir, throttle: gas, handbrake: t > .15 && t < enter };
  };
}
run('launch', 9, () => ({ throttle: 1 }), A, 0, 1);
run('brake', 4, () => ({ brake: 1 }), A, 28);
run('grip turn no gas', 3, () => ({ steer: 1, throttle: .0 }), A, 14);
run('gas+left hold', 5, () => ({ steer: 1, throttle: 1 }), A, 14, .25);
run('handbrake, hands off', 5, t => ({ steer: t < .7 ? 1 : 0, throttle: t > .5 ? 1 : 0, handbrake: t > .1 && t < .6 }), A, 20, .25);
run('driver 35', 9, driver(35), A, 18);
run('driver 50', 9, driver(50), A, 18);
run('driver snow 35', 9, driver(35), S, 16);
run('clutch kick', 4, t => ({ steer: t < .9 ? .8 : 0, throttle: 1, clutch: t > .3 && t < .5 }), A, 16, .25);
run('lift-off', 3, t => ({ steer: .5, throttle: t < .8 ? .6 : 0 }), A, 22, .25);
run('transition', 6, t => ({ steer: t < 1.1 ? 1 : t < 1.5 ? 0 : t < 3 ? -1 : 0, throttle: 1, handbrake: t < .5 }), A, 20, .25);
run('donut from 0', 6, () => ({ steer: 1, throttle: 1 }), A, 0);
run('snow hold', 5, () => ({ steer: 1, throttle: 1 }), S, 14);
run('ice hold', 5, () => ({ steer: 1, throttle: 1 }), I, 14);
run('reverse', 3, () => ({ brake: 1, steer: 1 }), A, 0);
