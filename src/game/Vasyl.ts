// «Пане, дайте пару копійок». Згадка про Василя Парфана, якого знало все місто (1955–2025). Говорить лише його справжніми словами;
// штовхнути його чи отримати за нього очки не можна. Рішення про сцену — improvements_future.md, розділ 3.
import * as THREE from 'three';
import { patch } from '../scene/shared';
import type { Man, People } from '../map/People';
import type { Game } from './Game';
import { seeded, today } from './Meet';

const N = 'Василь Парфан', ASK = ['Пане, дайте пару копійок', 'Пані, дайте пару копійок'], NO = 'То ставай коло мене, зараз будеш мати', TEN = 'Без духовності не буде України, буде духовність, повага та любов — буде Україна!', FIFTY = 'Добро буде, якщо ми будемо один одному робити добро. Оце врятує нас всіх';
/** де його можна зустріти: вхід на стометрівку, книгарня, ринок */
const PLACES: [number, number, number, number][] = [[-254.4, 162.6, -.6, 9], [-112.6, -262.4, 0, 0], [60, -382, 0, 0]];
type Own = Man & { own: NonNullable<Man['own']> };

export class Vasyl {
  m: Own | null = null; at: [number, number, number] | null = null; root = new THREE.Group(); private book: THREE.Mesh; private beard: THREE.Mesh; private state: 'read' | 'come' | 'wait' | 'walk' | 'back' = 'read'; private t = 0; private stop = 0; private turn = 0; private nod = 0; private hi = false; private shelf: THREE.Mesh;
  constructor(private game: Game, private people: People) {
    const mk = (g: THREE.BufferGeometry, col: number, k: string) => { const o = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ color: col, roughness: .85, envMapIntensity: .4 }), { key: k })); o.castShadow = true; return o; }, bk = () => { const a = new THREE.BoxGeometry(.13, .018, .19).rotateZ(.28).translate(-.062, 0, 0), b = new THREE.BoxGeometry(.13, .018, .19).rotateZ(-.28).translate(.062, 0, 0), p = [a, b]; const g = new THREE.BufferGeometry(), P: number[] = [], Q: number[] = []; for (const q of p) { const u = q.toNonIndexed(); P.push(...u.attributes.position.array); Q.push(...u.attributes.normal.array); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); return g; };
    this.book = mk(bk(), 0xd8cfba, 'vasyl-book'); this.beard = mk(new THREE.SphereGeometry(.082, 8, 6).scale(.95, 1.15, .62), 0xc9c6c0, 'vasyl-beard'); this.root.add(this.book, this.beard); this.root.visible = false; game.d.scene.add(this.root);
    this.shelf = mk(new THREE.BoxGeometry(.21, .045, .15), 0x6d2f2a, 'vasyl-gift'); this.shelf.position.set(.24, .985, -1.42); this.shelf.rotation.y = .35; this.shelf.visible = !!game.save.flag('vasylBook'); game.d.car.model.body.add(this.shelf);
    game.mods.push({ step: dt => this.step(dt), look: () => this.look(), render: () => this.render(), reset: () => { this.state = 'read'; this.stop = 0; } });
  }
  /** де він сьогодні */
  spot(): [number, number, number] | null {
    if (this.at) return this.at; const g = this.game; if (!g.nav) return null; const R = seeded(today() * 13 % 2147483647 || 1); for (let i = 0; i < 6; i++) R(); const r = R(), q = PLACES[r < .66 ? 0 : r < .83 ? 1 : 2]; if (q[3]) return this.at = [q[0], q[1], q[2]];
    const e = g.d.road(q[0], q[1], '', 4), w = g.nav.width(e[0], e[1]) / 2 + 1.7, dx = q[0] - e[0], dz = q[1] - e[1], s = dx * Math.cos(e[2]) - dz * Math.sin(e[2]) < 0 ? -1 : 1; return this.at = [e[0] + Math.cos(e[2]) * w * s, e[1] - Math.sin(e[2]) * w * s, Math.atan2(-Math.cos(e[2]) * s, Math.sin(e[2]) * s)];
  }
  private look() {
    const g = this.game, s = this.spot(), p = g.d.car.phys; if (!s || !this.people['ways'].length) return; const D = Math.hypot(s[0] - p.x, s[1] - p.z); if (D < 110 && !this.m) { const m = this.m = this.people.actor(s[0], s[1], s[2], .137, 0x2c3038) as Own; m.sc = .97; m.own.h = s[2]; m.own.v = 1.35; m.own.up = -1; this.state = 'read'; this.hi = false; } else if (D > 125 && this.m) { this.people.drop(this.m); this.m = null; this.root.visible = false; }
    this.shelf.visible = !!g.save.flag('vasylBook');
  }
  private step(dt: number) {
    const g = this.game, m = this.m, s = this.at; if (!m || !s) return; const p = g.d.car.phys, V = p.speed, D = Math.hypot(m.x - p.x, m.z - p.z), H = Math.hypot(s[0] - p.x, s[1] - p.z); this.t += dt; this.nod = Math.max(0, this.nod - dt); this.turn -= dt; if (this.turn < 0) this.turn = 7 + Math.random() * 9;
    /* щедрих упізнає здалеку й махає рукою першим */ if (!this.hi && this.state === 'read' && g.save.flag('vasylGave') >= 50 && D < 34 && !g.races.run) { this.hi = true; this.nod = 3.2; }
    m.own.up = this.nod > 1.2 && this.hi ? 1 : -1; const side = () => { const c = Math.cos(p.heading), q = Math.sin(p.heading), k = (m.x - p.x) * c - (m.z - p.z) * q < 0 ? -1 : 1; m.own.x = p.x + c * 1.75 * k + q * .35; m.own.z = p.z - q * 1.75 * k + c * .35; m.own.h = Math.atan2(p.x - m.own.x, p.z - m.own.z); };
    if (this.state === 'read') { m.own.x = s[0]; m.own.z = s[1]; m.own.h = s[2]; if (H < 15 && V < .8 && !g.busy && !g.ui.open && Date.now() / 1000 - g.save.flag('vasylT') > 600) { if ((this.stop += dt) > 1) { this.stop = 0; this.state = 'come'; this.t = 0; } } else this.stop = 0; }
    else if (this.state === 'come') { side(); if (V > 3 || H > 24 || this.t > 16) this.go('back'); else if (D < 2.5) { this.state = 'wait'; this.t = 0; this.ask(); } }
    else if (this.state === 'wait') { m.own.x = m.x; m.own.z = m.z; m.own.h = Math.atan2(p.x - m.x, p.z - m.z); if (D > 7 || this.t > 45) { if (g.ui.cls.includes('vasyl')) g.ui.close(); this.go('back'); } }
    else if (this.state === 'walk') { side(); m.own.v = 1.6; if (this.t > 7 || H > 22) this.go('back'); }
    else { m.own.v = 1.2; m.own.x = s[0]; m.own.z = s[1]; m.own.h = s[2]; if (Math.hypot(m.x - s[0], m.z - s[1]) < .5) this.state = 'read'; }
  }
  private go(s: 'back' | 'walk') { this.state = s; this.t = 0; }
  private ask() {
    const g = this.game, she = +g.garage.val('pShe'); g.save.flag('vasylT', Math.floor(Date.now() / 1000)); g.ui.speak(N, ASK[she ? 1 : 0], 8);
    const give = (v: number) => () => { if (v && !g.save.pay(-v)) v = 0; if (!v) { g.ui.speak(N, NO, 6); this.go('walk'); return; } const all = g.save.flag('vasylGave') + v; g.save.flag('vasylGave', all); this.nod = 1.1; if (v === 10) g.ui.speak(N, TEN, 8); if (v === 50) { g.ui.speak(N, FIFTY, 8); const p = g.d.car.phys, q = g.quests.next(p.x, p.z); if (q) setTimeout(() => { g.goTo(q.x, q.z, 'Подарунок'); g.d.hud.toast('Він показав на карті подарунок', 'rec'); }, 2600); }
      if (all >= 500 && !g.save.flag('vasylBook')) setTimeout(() => { g.save.flag('vasylBook', 1); this.shelf.visible = true; g.d.audio.chime(7); g.ui.card('<small>Стометрівка</small><h2>Він купив нову книжку</h2><p>А стару подарував тобі. Вона лежить на полиці біля заднього скла.</p>', [{ t: 'Дякую', k: 'main', on: () => { } }], 'ask'); }, v === 50 ? 6500 : 1800); setTimeout(() => { if (this.state === 'wait') this.go('back'); }, 5200); };
    g.ui.card('', [{ t: '1 ₴', on: give(1) }, { t: '10 ₴', on: give(10) }, { t: '50 ₴', on: give(50) }, { t: 'Нема дрібних', on: give(0) }], 'ask vasyl', 40000);
  }
  private render() {
    const m = this.m; this.root.visible = !!m && Math.hypot(m.x - this.game.d.follow.cam.position.x, m.z - this.game.d.follow.cam.position.z) < 90; if (!m || !this.root.visible) return; const s = Math.sin(m.h), c = Math.cos(m.h), k = m.sc, y = .1 + Math.abs(Math.cos(m.ph)) * .028 * m.amp * k, P = (x: number, h: number, z: number): [number, number, number] => [m.x + (c * x + s * z) * k, y + h * k, m.z + (-s * x + c * z) * k];
    const n = this.nod > 0 && this.nod < 1.1 ? Math.sin(this.nod * 9) * .02 : 0; this.beard.position.set(...P(0, 1.565 - n, .075)); this.beard.rotation.set(0, m.h, 0); const wv = m.up > .4; this.book.position.set(...P(wv ? -.23 : 0, wv ? .86 : 1.12 + (this.turn < .5 ? Math.sin(this.turn * 12) * .012 : 0), wv ? .06 : .25)); this.book.rotation.set(wv ? 1.3 : .75, m.h, 0, 'YXZ');
  }
}
