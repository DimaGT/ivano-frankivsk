// Перевірка зіткнень: з різних кутів і швидкостей авто не проходить крізь стіну і не «вибухає».
import { DriftPhysics } from '../src/car/DriftPhysics.ts';
const A = { mu: 1, drag: 0, kind: 0 }; let bad = 0, n = 0, maxOut = 0;
for (const v of [3, 10, 25, 45, 60]) for (let a = 0; a <= 90; a += 7.5) for (const steer of [-1, 0, 1]) for (const wall of ['seg', 'corner', 'tree']) {
  const c = new DriftPhysics(), h = a / 57.3; c.reset(-Math.sin(h) * 9, -9 * Math.cos(h) - 3, h); c.vx = Math.sin(h) * v; c.vz = Math.cos(h) * v; c.wheelW = v / .345; c.u = c.speed = v;
  const s = wall === 'seg' ? [-400, 0, 400, 0] : wall === 'corner' ? [-400, 0, 0, 0, 0, 0, 0, 400] : [], o = { segs: s, nSeg: s.length / 4, circles: wall === 'tree' ? [{ x: 0, z: 0, r: .2 }] : [] };
  for (let i = 0; i < 240; i++) { c.step({ throttle: 1, brake: 0, steer, handbrake: false }, A, A, o); maxOut = Math.max(maxOut, c.speed - v); }
  n++; const pen = wall === 'seg' && c.z > .2; if (!isFinite(c.x + c.z + c.heading) || pen || Math.abs(c.r) > 3.5) { bad++; console.log('BAD', v, a, steer, wall, c.x, c.z); }
}
console.log({ n, bad, maxOut: maxOut.toFixed(1) });
