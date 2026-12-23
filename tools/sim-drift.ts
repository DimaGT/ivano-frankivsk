import { DriftPhysics } from '../src/car/DriftPhysics.ts';
const A = { mu: 1.0, drag: 0, kind: 0 }, S = { mu: .72, drag: .5, kind: 1 }, I = { mu: .4, drag: 0, kind: 2 };
const D = 57.3;
function run(name: string, sec: number, f: (t: number, c: DriftPhysics) => any, surf = A, v0 = 0, every = .5) {
  const c = new DriftPhysics(); c.reset(0, 0, 0); c.vz = v0; c.u = c.speed = v0; c.gear = v0 > 10 ? 2 : 1; c.wheelW = v0 / .345; console.log('\n# ' + name);
  for (let i = 0; i < sec * 60; i++) { const t = i / 60; c.step({ throttle: 0, brake: 0, steer: 0, handbrake: false, ...f(t, c) }, surf, surf, null);
    if (i % Math.round(every * 60) === 0) console.log(`t=${t.toFixed(1)} V=${(c.speed * 3.6).toFixed(0)} beta=${(c.slip * D).toFixed(0)} r=${c.r.toFixed(2)} st=${(c.steer * D).toFixed(0)} g${c.gear} ${c.rpm.toFixed(0)} whl=${(c.wheelW * .345 * 3.6).toFixed(0)} R=${(c.speed / Math.abs(c.r || 1e9)).toFixed(0)} pos=${c.x.toFixed(0)},${c.z.toFixed(0)} hd=${(c.heading * D).toFixed(0)}`); }
}
run('launch', 9, () => ({ throttle: 1 }), A, 0, 1);
run('brake', 4, () => ({ brake: 1 }), A, 28);
run('grip turn no gas', 3, () => ({ steer: 1, throttle: .0 }), A, 14);
run('gas+left from 50', 7, () => ({ steer: 1, throttle: 1 }), A, 14);
run('handbrake entry then hold neutral+gas', 7, t => ({ steer: t < .7 ? 1 : 0, throttle: t > .5 ? 1 : 0, handbrake: t > .1 && t < .6 }), A, 20);
run('transition', 9, t => ({ steer: t < 2.5 ? 1 : t < 5.5 ? -1 : 1, throttle: 1, handbrake: t < .5 }), A, 20);
run('exit: release', 6, t => ({ steer: t < 2 ? 1 : 0, throttle: t < 2.5 ? 1 : 0, handbrake: t < .4 }), A, 20);
run('exit: countersteer', 5, t => ({ steer: t < 2 ? 1 : t < 3 ? -1 : 0, throttle: 1, handbrake: t < .4 }), A, 20);
run('donut from 0', 6, () => ({ steer: 1, throttle: 1 }), A, 0);
run('snow', 6, () => ({ steer: 1, throttle: 1 }), S, 14);
run('ice', 6, () => ({ steer: 1, throttle: 1 }), I, 14);
run('ice donut', 8, () => ({ steer: 1, throttle: 1 }), I, 0);
run('snow donut', 8, () => ({ steer: 1, throttle: 1 }), S, 0);
run('reverse', 3, () => ({ brake: 1, steer: 1 }), A, 0);
