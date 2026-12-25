// Школа дрифту: п'ять коротких вправ на накатаному майданчику. Після помилки — одна конкретна порада: гра бачить газ, кермо, ручник і кут, тож знає, що сталось.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from '../scene/shared';
import type { Car } from '../car/Car';
import type { ChunkManager } from '../map/ChunkManager';
import type { GameHud } from '../ui/GameHud';
import type { Controls } from '../ui/Controls';
import { wrap } from './Nav';

interface Step { n: string; /** підказка: клавіатура / телефон */ t: (k: (a: string) => string, touch: boolean, say: (a: 'gas' | 'hb') => string) => string; goal: number }
const B = (s: string) => `<b>${s}</b>`, nm = (c: string) => c.replace(/^Key|^Digit/, '').replace('Space', 'Пробіл').replace(/^Shift.*/, 'Shift').replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→');
const STEPS: Step[] = [
  { n: 'Зірви зад ручником', goal: 1, t: (k, m, y) => `Розженись, поверни кермо й коротко смикни ${B(m ? y('hb') : nm(k('hb')))}. Зад піде вбік — це й є початок заносу.` },
  { n: 'Коло навколо ялинки', goal: 1, t: (k, m, y) => `Обʼїдь ялинку боком. ${B(m ? y('gas') : nm(k('gas')))} збільшує кут, відпустив — авто випрямляється.` },
  { n: 'Три секунди на дузі', goal: 1, t: () => 'Втримай занос три секунди. Кермо крути туди, куди летить машина, а не туди, куди дивиться капот.' },
  { n: 'Вісімка', goal: 1, t: () => 'Обʼїдь боком одну ялинку, а потім другу в інший бік. Щоб перекласти авто, на мить відпусти газ.' },
  { n: 'Коротка вулиця', goal: 1, t: () => 'Два повороти справжньою вулицею. Стрілка вгорі веде до фінішу, їдь боком.' },
];
export const PAD_R = 44;

export class School {
  on = false; i = 0; root = new THREE.Group(); private v = 0; private a0 = 0; private leg = 0; private dirA = 0; private grace = 0; private hbT = 0; private hist: [number, number, number][] = []; private tipT = 0; private spun = false; private ok = 0; private wait = 0; private best = 0; private x = 0; private z = 0; private trees: THREE.InstancedMesh | null = null; private circles: { x: number; z: number; r: number }[] = [];
  done: () => void = () => { }; street: () => void = () => { }; quit: () => void = () => { }; place: (x: number, z: number, h: number) => void = () => { }; chime: (n: number) => void = () => { };
  constructor(private city: ChunkManager, private hud: GameHud, private ctl: Controls, private at: [number, number, number]) { [this.x, this.z] = at; }
  private build() {
    if (this.root.children.length) return; const P = this.city.props, g = new THREE.CircleGeometry(PAD_R, 72).rotateX(-Math.PI / 2), m = patch(new THREE.MeshStandardMaterial({ color: 0xcfdcee, roughness: .28, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { key: 'pad', color: `{ vec2 c=vWP.xz-vec2(${this.x.toFixed(1)},${this.z.toFixed(1)}); float r=length(c),n=vn(vWP.xz*.35),s=vn(vWP.xz*vec2(3.1,2.7)); diffuseColor.rgb=mix(vec3(.50,.60,.74),vec3(.72,.79,.90),smoothstep(.25,.8,n)*.8+s*.2); diffuseColor.a=smoothstep(${PAD_R}.,${PAD_R - 5}.,r)*.94; }`, rough: 'roughnessFactor=mix(.16,.55,vn(vWP.xz*.35));' });
    const pad = new THREE.Mesh(g, m); pad.position.set(this.x, .12, this.z); pad.receiveShadow = true; pad.layers.set(1); pad.renderOrder = 2; this.root.add(pad);
    const berm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 4, 0, 6.2832, 0, 1.5).scale(2.9, .75, 1.5), patch(new THREE.MeshStandardMaterial({ color: 0xdde6f2, roughness: 1 }), { key: 'padb' }), 60), q = new THREE.Matrix4(); for (let i = 0; i < 60; i++) { const a = i / 60 * 6.2832; q.makeRotationY(-a + Math.PI / 2); q.setPosition(this.x + Math.cos(a) * (PAD_R + 1), .02, this.z + Math.sin(a) * (PAD_R + 1)); berm.setMatrixAt(i, q); } berm.computeBoundingSphere(); berm.receiveShadow = true; berm.layers.set(1); this.root.add(berm);
    this.trees = new THREE.InstancedMesh(P.trees[2], P.mat.tree, 2); this.trees.castShadow = true; this.trees.layers.set(1); this.trees.frustumCulled = false; this.root.add(this.trees);
    const c = new THREE.ConeGeometry(.2, .7, 8, 1, true).translate(0, .38, 0), base = new THREE.BoxGeometry(.46, .06, .46); const mm = mergeGeometries([c.toNonIndexed(), base.toNonIndexed()])!, cones = new THREE.InstancedMesh(mm, patch(new THREE.MeshStandardMaterial({ color: 0xf05a14, roughness: .7 }), { key: 'cone', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*.5*uNight;' }), 16); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832; q.makeTranslation(this.x + Math.cos(a) * (PAD_R - 4), .12, this.z + Math.sin(a) * (PAD_R - 4)); cones.setMatrixAt(i, q); } cones.computeBoundingSphere(); cones.layers.set(1); this.root.add(cones);
  }
  private plant(l: [number, number][]) { this.circles.forEach(c => { const i = this.city.extraCircles.indexOf(c); if (i >= 0) this.city.extraCircles.splice(i, 1); }); this.circles = l.map(([a, b]) => ({ x: this.x + a, z: this.z + b, r: .5 })); this.city.extraCircles.push(...this.circles); const m = new THREE.Matrix4(); if (this.trees) { this.trees.count = l.length; l.forEach(([a, b], i) => { m.makeScale(.62, .62, .62); m.setPosition(this.x + a, .1, this.z + b); this.trees!.setMatrixAt(i, m); }); this.trees.instanceMatrix.needsUpdate = true; } }
  start(i = 0) { this.build(); this.on = true; this.go(i); }
  private go(i: number) {
    this.i = i; this.v = this.leg = this.dirA = this.ok = this.wait = this.best = 0; this.spun = false; this.hist.length = 0; if (i === 4) { this.city.pad = null; this.plant([]); this.draw(); this.street(); return; }
    this.city.pad = { x: this.x, z: this.z, r: PAD_R, s: i === 0 ? { mu: .46, drag: 0, kind: 2 } : { mu: .6, drag: .02, kind: 2 } }; this.plant(i === 1 ? [[0, 0]] : i === 3 ? [[0, -14], [0, 14]] : []);
    const s = i === 1 ? [13, -14, 0] : i === 3 ? [15, -16, 0] : [-6, -34, .15]; this.place(this.x + s[0], this.z + s[1], s[2]); this.draw();
  }
  private draw(msg = '') { const s = STEPS[this.i]; this.hud.card(`<small>Школа, вправа ${this.i + 1} з 5</small><h2>${s.n}</h2><p>${s.t(a => this.ctl.key(a), this.ctl.touch, a => this.ctl.say(a))}</p><div class="prog"><i></i></div><p class="tipz">${msg}</p>`, [{ t: 'Пропустити', on: () => this.next(true), keep: true }, { t: 'Вийти', on: () => this.stop(), keep: true }], 'lesson'); }
  private tip(t: string) { const e = document.querySelector('#card .tipz'); if (e) e.textContent = t; this.tipT = 5; }
  stop() { this.end(); this.quit(); }
  private end() { this.on = false; this.city.pad = null; this.plant([]); this.hud.close(); }
  next(skip = false) { if (this.i >= 4) { this.end(); if (skip) this.quit(); else this.done(); } else { this.chime(3 + this.i); this.go(this.i + 1); } }
  /** чому розвернуло: дивимось на останні півтори секунди */
  private why() { const h = this.hist, n = h.length || 1, hb = h.reduce((s, q) => s + q[2], 0) / 60, th = h.reduce((s, q) => s + q[0], 0) / n, late = h.findIndex(q => q[1] > .1); return hb > .75 ? 'Ручник тримав задовго: досить короткого ривка' : th > .82 ? 'Забагато газу: пригальмуй ногу, коли кут росте' : late < 0 || late > h.length * .55 ? 'Кермо повернув запізно: крути в бік заносу, щойно зад пішов' : 'Кут завеликий: трохи менше газу й більше керма в бік заносу'; }
  step(dt: number, car: Car) {
    if (!this.on || this.i === 4) return; const p = car.phys, V = p.speed, a = Math.abs(p.slip) * 57.3, X = p.x - this.x, Z = p.z - this.z; if (this.wait > 0) { if ((this.wait -= dt) <= 0) this.next(); return; }
    if (Math.hypot(X, Z) > PAD_R + 26) { this.go(this.i); this.tip('Тренуємось на майданчику. Почни ще раз'); return; }
    const counter = V > 4 ? p.steer * Math.sign(wrap(Math.atan2(p.vx, p.vz) - p.heading)) : 0; this.hist.push([p.throttle, counter, this.ctl.input.handbrake ? 1 : 0]); if (this.hist.length > 90) this.hist.shift(); this.hbT = this.ctl.input.handbrake ? .9 : this.hbT - dt; this.tipT -= dt; const spin = a > 105 && V > 3; if (spin && !this.spun && this.i > 0) { this.spun = true; this.tip(this.why()); } else if (a < 40) this.spun = false;
    const dr = p.drifting && a > 12 && a < 95; this.grace = dr ? 1.1 : this.grace - dt; const ang = Math.atan2(X, Z);
    if (this.i === 0) { this.ok = Math.max(this.ok * (V > 1 ? 1 : .98), Math.min(1, a / 28) * (this.hbT > 0 ? 1 : .4) * (V > 3.5 ? 1 : 0)); if (this.ctl.input.handbrake && V < 5.5 && this.tipT < 0) this.tip('Розженись сильніше: хоча б до 25 км/год'); else if (this.ctl.input.handbrake && V > 6 && Math.abs(p.steer) < .08 && this.tipT < 0) this.tip('Спершу поверни кермо, потім смикай ручник'); }
    else if (this.i === 1) { const d = Math.hypot(X, Z), w = wrap(ang - this.a0); if (this.grace > 0 && d < 30 && Math.abs(w) < .3) { if (Math.sign(w) !== this.dirA && Math.abs(this.v) > .3) this.v = 0; this.dirA = Math.sign(w) || this.dirA; this.v += Math.abs(w); } else if (this.grace <= 0) this.v = Math.max(0, this.v - dt * .8); if (d > 30 && this.tipT < 0) this.tip('Задалеко від ялинки: менше газу, більше керма'); this.ok = this.v / 6.0; }
    else if (this.i === 2) { if (dr && a > 14) this.v += dt; else if (this.grace < .7) { if (this.v > .8 && this.tipT < 0) this.tip(V < 5 ? 'Занос згас: додай газу раніше' : 'Тримай газ рівно, не кидай'); this.v = 0; } this.ok = this.v / 3; }
    else { const cz = this.leg ? 14 : -14, w = wrap(Math.atan2(X, Z - (this.circles[this.leg ? 1 : 0] ? cz : 0)) - this.a0), first = this.leg === 0; if (this.grace > 0 && Math.hypot(X, Z - cz) < 24 && Math.abs(w) < .35) { const s = Math.sign(w); if (first) { if (s !== this.dirA && Math.abs(this.v) > .3) this.v = 0; if (this.v < .3) this.dirA = s; } else if (s === this.dirA) w && (this.v = Math.max(0, this.v - Math.abs(w))); if (first ? s === this.dirA : s !== this.dirA) this.v += Math.abs(w); } if (first && this.v > 3.6) { this.leg = 1; this.v = 0; this.chime(2); this.tip('Тепер друга ялинка, в інший бік'); } this.ok = (this.leg ? .5 : 0) + Math.min(.5, this.v / 3.6 * .5); this.a0 = Math.atan2(X, Z - (this.leg ? 14 : -14)); }
    if (this.i === 1) this.a0 = ang; this.best = Math.max(this.best, this.ok); const e = document.querySelector<HTMLElement>('#card .prog i'); if (e) e.style.width = (Math.min(1, this.ok) * 100).toFixed(0) + '%';
    if (this.ok >= 1) { this.wait = 1.6; this.chime(5); const t = document.querySelector('#card .tipz'); if (t) t.innerHTML = '<b class="yes">Є! Файно пішло</b>'; }
  }
}
