// Шлагбауми на в'їздах до пішохідної частини вулиці Шевченка: під'їхав помалу чи посигналив — стріла йде вгору; влетів — стріла відлітає, а за хвилину-другу ставлять нову.
import * as THREE from 'three';
import type { Game } from './Game';
import type { Events } from './Events';
import type { Traffic } from '../map/Traffic';
import { Stuff, thing } from './stuff';

/** де стоїть: точка на вулиці Шевченка */
export const LIFTS: [number, number][] = [[-325, 296], [-537, 533]];
interface Lift { x: number; z: number; h: number; W: number; k: number; open: number; ask: number; arm: THREE.Mesh; root: THREE.Group; lamp: THREE.Mesh; fly: { v: number[]; r: number } | null; gone: number; said: number }
export class Barriers {
  list: Lift[] = []; private honk = 0; private side = new Map<Lift, number>();
  constructor(private game: Game, private traffic: Traffic, events: Events) { events.onHonk.push(() => { this.honk = 1.2; }); game.mods.push({ step: dt => this.step(dt), render: dt => this.render(dt) }); }
  /** ставимо, коли завантажився граф вулиць: з нього ширина й напрям */
  private build() {
    const g = this.game; for (const [X, Z] of LIFTS) { const [x, z, h] = g.d.road(X, Z, '', 3), W = Math.max(2.6, g.nav!.width(x, z) / 2), fx = Math.sin(h), fz = Math.cos(h), rx = -fz, rz = fx, o = W + .55, px = x + rx * o, pz = z + rz * o, qx = x - rx * o, qz = z - rz * o, s = new Stuff(), a = new Stuff(), l = new Stuff();
      s.box(.36, 1.08, .3, px, 0, pz, 0xf0b41e, 0, h).box(.4, .06, .34, px, 1.08, pz, 0x26282c, 0, h).box(.6, .1, .5, px, 0, pz, 0x8a8d90, 0, h).cyl(.05, 1, qx, 0, qz, 0x26282c).box(.12, .1, .2, qx, .95, qz, 0x26282c, 0, h); /* стійка зі знаком «в'їзд заборонено» і камерою */ s.cyl(.04, 2.9, px + rx * .5, 0, pz + rz * .5, 0x9a9ea4); for (const e of [-1, 1]) { const d = new THREE.CylinderGeometry(.3, .3, .03, 20).rotateX(Math.PI / 2).rotateY(h).translate(px + rx * .5 + fx * e * .05, 2.45, pz + rz * .5 + fz * e * .05); s.put(d, 0xc8202a, 0); s.box(.4, .1, .03, px + rx * .5 + fx * e * .075, 2.4, pz + rz * .5 + fz * e * .075, 0xf4f4f2, 0, h); } s.box(.12, .1, .22, px + rx * .5, 2.86, pz + rz * .5, 0xe8eaec, 0, h);
      const N = Math.round(o * 2 / .6); for (let i = 0; i < N; i++) a.box(.6, .1, .06, .3 + i * .6, -.05, 0, i % 2 ? 0xc8202a : 0xf4f4f2); a.box(.5, .22, .12, -.28, -.11, 0, 0x26282c); a.ball(.05, N * .6 - .1, .09, 0, 0xff2010, 3); a.ball(.05, N * .3, .09, 0, 0xff2010, 3); l.ball(.07, px, 1.2, pz, 0x30ff60, 7);
      const root = new THREE.Group(), arm = thing(a), lamp = thing(l, false); arm.position.set(px, 1, pz); arm.rotation.order = 'YXZ'; arm.rotation.y = h; root.add(thing(s), arm, lamp); g.d.scene.add(root); g.d.city.extraCircles.push({ x: px, z: pz, r: .3 }, { x: qx, z: qz, r: .14 }); this.list.push({ x, z, h, W, k: 0, open: 0, ask: 0, arm, root, lamp, fly: null, gone: 0, said: 0 }); }
  }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys; if (!this.list.length) { if (g.nav && (g.d.city as any).chunks?.size) this.build(); return; } this.honk -= dt;
    for (const L of this.list) { const dx = p.x - L.x, dz = p.z - L.z, D = Math.hypot(dx, dz), s = Math.sin(L.h), c = Math.cos(L.h), u = dx * s + dz * c, v = Math.abs(dx * c - dz * s); if (D > 170) { this.side.delete(L); continue; } L.said -= dt; const o = this.side.get(L); this.side.set(L, u);
      if (L.gone > 0) { if ((L.gone -= dt) <= 0) { L.fly = null; L.k = 1; L.open = 1.5; const o = L.W + .55; L.arm.position.set(L.x - c * o, 1, L.z + s * o); L.arm.rotation.set(0, L.h, 0); L.arm.visible = true; } continue; }
      if (g.races.run || D < 22 && this.honk > 0 || D < 15 && v < 7 && p.speed < 5.5 && (L.ask += dt) > .55) { if (L.open <= 0 && L.k < .1 && D < 60) { g.d.audio.click(1); if (L.said < 0 && !g.busy && !g.ui.talking && Math.random() < .5) { L.said = 90; g.ui.speak('Охоронець', D < 22 && this.honk > 0 ? 'Чую, чую! Відчиняю, не дуди.' : 'Проїжджайте помалу, тут люди ходять.', 3.5); } } L.open = Math.max(L.open, 3.2); } if (D > 17) L.ask = 0;
      for (const q of this.traffic.cars) if (Math.abs(q.x - L.x) < 16 && Math.hypot(q.x - L.x, q.z - L.z) < 14) { L.open = Math.max(L.open, 1.2); break; }
      if (L.open > 0 || D < 3.6) { L.open -= dt; L.k = Math.min(1, L.k + dt / 1.1); } else L.k = Math.max(0, L.k - dt / 1.6);
      /* передок авто перетнув лінію під опущеною стрілою */ const f = Math.abs(Math.cos(p.heading - L.h)) * 2.2 + .3; if (L.k < .55 && v < L.W + .6 && o !== undefined && (Math.abs(u) < f && Math.abs(o) >= f || o * u < 0 && Math.abs(o - u) < 6) && p.speed > 3.5 && !p.air) this.crash(L);
    }
  }
  private crash(L: Lift) { const g = this.game, p = g.d.car.phys, V = p.speed; p.vx *= .88; p.vz *= .88; L.fly = { v: [p.vx * .75, 3.2 + V * .12, p.vz * .75], r: 5 + V * .25 }; L.gone = 75; g.d.audio.clang(5); g.d.audio.thump(.7); g.d.follow.kick(.06); const paid = g.save.pay(-60); g.d.hud.toast(paid ? 'Шлагбаум збито −60 ₴' : 'Шлагбаум збито', 'bad'); if (!g.ui.talking) g.ui.speak('Охоронець', ['Агов! Третій за тиждень!', 'Та він же відчиняється! Сам! Треба було лише пригальмувати!', 'Запишу: стріла вийшла з ладу. Точніше, вилетіла.'][Math.random() * 3 | 0], 4); }
  private render(dt: number) { const c = this.game.d.follow.cam.position; for (const L of this.list) { L.root.visible = Math.hypot(L.x - c.x, L.z - c.z) < 220; if (!L.root.visible) continue; const a = L.arm; if (L.fly) { const F = L.fly; F.v[1] -= 9.8 * dt; a.position.x += F.v[0] * dt; a.position.y += F.v[1] * dt; a.position.z += F.v[2] * dt; a.rotation.y += F.r * dt; a.rotation.z += F.r * .4 * dt; if (a.position.y < .12) { a.position.y = .12; F.v = F.v.map((v, i) => i === 1 ? Math.max(0, -v * .3) : v * .5); F.r *= .5; a.rotation.z *= .6; } if (L.gone < 60) a.visible = false; continue; } const k = L.k; a.rotation.z = k * k * (3 - 2 * k) * 1.42; L.lamp.visible = k > .5; } }
}
