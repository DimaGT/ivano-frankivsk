// Пішки: виходиш з авто, ходиш від першого лиця, ліпиш сніжки. Авто стоїть на ручнику й чекає; далі за 170 м від нього місто не вантажиться, тож туди вже машиною.
import * as THREE from 'three';
import type { Game } from './Game';
import type { People } from '../map/People';
import type { Spray } from '../atmosphere/TireTrails';
import { Stuff, thing } from './stuff';
import { prefs } from './Save';

const EYE = 1.66, R = .34, FAR = 170, BALLS = 10, G = 9.8; interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; on: boolean; mine: boolean; t: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export class Walk {
  on = false; /** стоїмо на місці: танець */ hold = false; /** погойдування в ритм: −1 чи 1 */ sway = 0; private sw = 0; x = 0; z = 0; h = 0; pitch = 0; vx = 0; vz = 0; private step0 = 0; private bob = 0; private cd = 0; private jump = 0; private vy = 0; private far = false; private f = 0;
  /** сніжка полетіла: сусіди мають її побачити */ onThrow: (b: number[]) => void = () => { }; /** вийшов або сів */ onFoot: (v: boolean) => void = () => { }; /** у кого можна влучити, крім перехожих: точки гравців */ foes: () => { x: number; y: number; z: number; r: number; hit: () => void }[] = () => [];
  private balls: Ball[] = Array.from({ length: BALLS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, on: false, mine: false, t: 0 })); private im: THREE.InstancedMesh; private m4 = new THREE.Matrix4(); private hand = new THREE.Group(); private snow: THREE.Mesh; private swing = 0; private dot = document.createElement('i'); private pad = document.createElement('div'); private stick = [0, 0]; hits = 0;
  constructor(private game: Game, private people: People, private spray: Spray, private narrow: () => boolean) {
    const b = thing(new Stuff().ball(.055, 0, 0, 0, 0xeaf0ff, 0, 1, 1, 1, 7)), s = game.d.scene; this.im = new THREE.InstancedMesh(b.geometry, b.material, BALLS); this.im.count = 0; this.im.frustumCulled = false; this.im.layers.set(1); s.add(this.im);
    /* рукавиця зі сніжкою внизу кадру */ const g = thing(new Stuff().cyl(.052, .30, 0, -.32, 0, 0x23262c, 0, 9, .046).cyl(.055, .05, 0, -.05, 0, 0xc3203a, 0, 9).ball(.056, 0, .03, 0, 0x9c1a2e, 0, 1, 1.15, .8, 14).ball(.024, -.05, .035, .01, 0xc3203a, 0, 1, 1.7, 1), false); g.receiveShadow = false; g.geometry.computeBoundingSphere(); this.snow = thing(new Stuff().ball(.05, 0, .085, .03, 0xf1f5ff, 0, 1, 1, 1, 14), false); g.frustumCulled = this.snow.frustumCulled = false; /* руку веде камера, а рельєф піднімає її в шейдері */ this.hand.add(g, this.snow); this.hand.visible = false; s.add(this.hand);
    this.dot.id = 'aim'; document.querySelector('#hud')!.append(this.dot); if (game.d.ctl.touch) this.touch();
    game.mods.push({ step: dt => this.step(dt), render: (dt, p) => this.render(dt, p), key: c => this.key(c), reset: () => { if (this.on) this.leave(false); } });
  }
  /** телефон: лівий палець іде, правий крутить головою, кнопка кидає */
  private touch() {
    const P = this.pad; P.id = 'legs'; P.innerHTML = '<div class="js"><i></i></div><button class="th" aria-label="Кинути сніжку">Сніжка</button>'; document.querySelector('#hud')!.append(P); const j = P.querySelector<HTMLElement>('.js')!, k = j.querySelector<HTMLElement>('i')!, mv = (e: PointerEvent) => { const q = j.getBoundingClientRect(), r = q.width * .36, dx = (e.clientX - q.left - q.width / 2) / r, dy = (e.clientY - q.top - q.height / 2) / r, l = Math.max(1, Math.hypot(dx, dy)); this.stick = [dx / l, -dy / l]; k.style.transform = `translate(${dx / l * r}px,${dy / l * r}px)`; }, up = () => { this.stick = [0, 0]; k.style.transform = ''; };
    j.addEventListener('pointerdown', e => { j.setPointerCapture(e.pointerId); mv(e); }); j.addEventListener('pointermove', e => { if (j.hasPointerCapture(e.pointerId)) mv(e); }); j.addEventListener('pointerup', up); j.addEventListener('pointercancel', up); P.querySelector('.th')!.addEventListener('pointerdown', e => { e.preventDefault(); this.toss(); });
  }
  get can() { const g = this.game, p = g.d.car.phys; return !this.on && !g.away && !g.busy && !g.ui.open && p.speed < 1.2 && g.d.car.air < .05; }
  /** вийти: ліворуч від дверей водія, а якщо там стіна, то праворуч */
  out() {
    if (!this.can) return false; const g = this.game, p = g.d.car.phys, w = 1.55 + Math.max(0, g.d.car.model.geo.up) * .35; for (const s of [1, -1]) { const x = p.x + Math.cos(p.heading) * w * s, z = p.z - Math.sin(p.heading) * w * s; if (!this.free(x, z) && s > 0) continue; this.x = x; this.z = z; break; }
    this.h = p.heading; this.pitch = 0; this.vx = this.vz = this.jump = this.vy = 0; this.on = true; g.away = 'foot'; g.view = (cam, dt) => this.look(cam, dt); g.d.audio.clang(1); g.d.audio.click(.6); document.body.classList.add('afoot'); this.onFoot(true); g.d.hud.toast(g.d.ctl.touch ? 'Ліворуч іти, праворуч дивитись' : 'WASD: іти. Пробіл: сніжка. ' + (prefs.gear ? 'U' : 'F') + ': в авто'); this.tip(); return true;
  }
  /** сісти назад */ leave(say = true) { if (!this.on) return; const g = this.game; this.on = false; g.away = ''; g.view = null; this.hand.visible = false; document.body.classList.remove('afoot'); g.tip('walk', ''); g.d.follow.recenter(); g.d.follow.snap(); if (say) { g.d.audio.clang(1.4); this.onFoot(false); } else this.onFoot(false); }
  get near() { const p = this.game.d.car.phys, dx = this.x - p.x, dz = this.z - p.z, s = Math.sin(p.heading), c = Math.cos(p.heading), u = Math.abs(dx * c - dz * s), v = Math.abs(dx * s + dz * c), L = this.game.d.car.model.geo.far; return u < 2.1 && v < 3 + Math.max(0, L); }
  /** F, коли нікого поруч не чіпаємо; true — спрацювало */ act() { if (this.on) { if (this.near) { this.leave(); return true; } return false; } return this.out(); }
  turn(dx: number, dy: number) { this.h = wrap(this.h - dx * .0034); this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - dy * .0030)); }
  /** око фотографа: режим фото знімає звідси, а не облітає авто */ lens() { this.hand.visible = false; return { x: this.x, y: (this.game.d.city.deck(this.x, this.z)?.y || 0) + EYE, z: this.z, h: this.h, pitch: this.pitch }; }
  /** R: перепитати й перенести до свого авто */ private asked = false;
  private ask() {
    const g = this.game, p = g.d.car.phys, m = Math.round(Math.hypot(this.x - p.x, this.z - p.z)), no = () => { this.asked = false; g.ui.close(); }; if (this.asked && g.ui.open) { no(); this.leave(); return; } if (this.hold || g.ui.open) return; this.asked = true;
    g.ui.card(`<small>Пішки</small><h2>Повернутись в авто?</h2><p>${m > 5 ? `Воно за ${m} м звідси. Опинишся за кермом одразу.` : 'Воно поруч. Сядеш за кермо одразу.'}</p>`, [{ t: 'Так, в авто', k: 'main', on: () => { this.asked = false; this.leave(); } }, { t: 'Ще погуляю', on: no }], 'ask');
  }
  private key(c: string) { if (!this.on) return false; if (c === 'KeyR') { this.ask(); return true; } if (c === 'KeyC' || c === 'KeyV' || c === 'KeyL' || c === 'Horn') return true; return false; }
  private free(x: number, z: number) { const o = this.game.d.city.obstacles(x, z); for (let i = 0; i < o.nSeg; i++) { const k = i * 4, a = o.segs[k], b = o.segs[k + 1], dx = o.segs[k + 2] - a, dz = o.segs[k + 3] - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(a + dx * t - x, b + dz * t - z) < R) return false; } return true; }
  /** стіни, стовпи й авто не пускають */
  private push() {
    const C = this.game.d.city, o = C.obstacles(this.x, this.z), out = (cx: number, cz: number, r: number) => { const dx = this.x - cx, dz = this.z - cz, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { const k = r / d; this.x = cx + dx * k; this.z = cz + dz * k; const n = (this.vx * dx + this.vz * dz) / d; if (n < 0) { this.vx -= n * dx / d; this.vz -= n * dz / d; } } };
    for (let i = 0; i < o.nSeg; i++) { const k = i * 4, a = o.segs[k], b = o.segs[k + 1], dx = o.segs[k + 2] - a, dz = o.segs[k + 3] - b, t = Math.max(0, Math.min(1, ((this.x - a) * dx + (this.z - b) * dz) / (dx * dx + dz * dz || 1))); out(a + dx * t, b + dz * t, R); }
    for (const c of o.circles) if (c.r > 0) out(c.x, c.z, c.r + R * .7); const p = this.game.d.car.phys, L = 1.35 + Math.max(0, this.game.d.car.model.geo.far) * .5; for (const v of [-L, -L / 3, L / 3, L]) out(p.x + Math.sin(p.heading) * v, p.z + Math.cos(p.heading) * v, 1.02 + R);
    for (const a of this.game.fleet.list) if (a.show && Math.hypot(a.x - this.x, a.z - this.z) < 5) for (const v of [-1.3, 0, 1.3]) out(a.x + Math.sin(a.h) * v, a.z + Math.cos(a.h) * v, .95 + R);
    for (const c of C.moving) if (Math.hypot(c.x - this.x, c.z - this.z) < c.r + R) { const d = Math.hypot(this.x - c.x, this.z - c.z) || 1; this.x = c.x + (this.x - c.x) / d * (c.r + R); this.z = c.z + (this.z - c.z) / d * (c.r + R); }
  }
  private tip() { const g = this.game, k = g.d.ctl.touch ? '' : prefs.gear ? 'U: ' : 'F: '; g.tip('walk', this.on && this.near ? k + 'Сісти в авто' : '', () => { this.act(); }); }
  private step(dt: number) {
    this.cd -= dt; this.fly(dt); if (!this.on) return; const g = this.game, c = g.d.ctl, K = c.keys, d = (q: string, r: string) => K.has(q) || K.has(r); let f = (d('KeyW', 'ArrowUp') ? 1 : 0) - (d('KeyS', 'ArrowDown') ? 1 : 0) + this.stick[1], s = (d('KeyD', 'ArrowRight') ? 1 : 0) - (d('KeyA', 'ArrowLeft') ? 1 : 0) + this.stick[0]; const gp = navigator.getGamepads?.().find(q => q && q.mapping === 'standard'); if (gp) { const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0; if (Math.hypot(ax, ay) > .15) { s += ax; f -= ay; } if (gp.buttons[7]?.value > .5) this.toss(); if (gp.buttons[0]?.pressed && !this.padA) this.act(); this.padA = !!gp.buttons[0]?.pressed; if (!this.on) return; }
    if (g.ui.open || this.hold) f = s = 0; const l = Math.hypot(f, s), run = K.has('ShiftLeft') || K.has('ShiftRight') || l > .95 && !!this.stick[0], V = l > .05 ? Math.min(1, l) * (run ? 5.2 : 2.5) : 0, sn = Math.sin(this.h), cs = Math.cos(this.h), tx = l ? (sn * f - cs * s) / l * V : 0, tz = l ? (cs * f + sn * s) / l * V : 0, slip = g.d.city.surface(this.x, this.z).kind === 2 ? 1.5 : 9; const k = 1 - Math.exp(-dt * slip); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k; this.x += this.vx * dt; this.z += this.vz * dt; this.push();
    if (K.has('Space') && !this.hold) this.toss(); const v = Math.hypot(this.vx, this.vz); this.bob += v * dt * (run ? 1.05 : 1.35); if (Math.floor(this.bob) !== this.step0) { this.step0 = Math.floor(this.bob); g.d.audio.foot(run ? .16 : .1, g.d.city.surface(this.x, this.z).kind); }
    const p = g.d.car.phys, D = Math.hypot(this.x - p.x, this.z - p.z); if (D > FAR) { this.x = p.x + (this.x - p.x) * FAR / D; this.z = p.z + (this.z - p.z) * FAR / D; if (!this.far) { this.far = true; g.d.hud.toast('Далеко пішки не зайдеш. Машина чекає ззаду'); } } else if (D < FAR - 12) this.far = false;
    g.avoid.set('me', { x: this.x, z: this.z, r: 2.2 }); if (this.f++ % 8 === 0) this.tip();
  } private padA = false;
  private look(cam: THREE.PerspectiveCamera, dt: number) {
    const v = Math.min(1, Math.hypot(this.vx, this.vz) / 3), b = this.bob * Math.PI, calm = prefs.calm ? 0 : 1, y = EYE + Math.abs(Math.sin(b)) * -.035 * v * calm; if (cam.near !== .08 || cam.fov !== (this.narrow() ? 78 : 66)) { cam.near = .08; cam.fov = this.narrow() ? 78 : 66; cam.updateProjectionMatrix(); }
    this.sw += ((this.hold ? this.sway * .07 * calm : 0) - this.sw) * Math.min(1, dt * 6); const gy = this.game.d.city.deck(this.x, this.z)?.y || 0, sx = Math.sin(b) * .02 * v * calm + this.sw; cam.position.set(this.x + Math.cos(this.h) * sx, gy + y - Math.abs(this.sw) * .3, this.z - Math.sin(this.h) * sx); const cp = Math.cos(this.pitch); cam.up.set(0, 1, 0); cam.lookAt(cam.position.x + Math.sin(this.h) * cp, cam.position.y + Math.sin(this.pitch), cam.position.z + Math.cos(this.h) * cp); this.game.d.follow.view = this.h;
    this.swing = Math.max(0, this.swing - dt * 3.2); const q = this.swing, a = q > .5 ? (1 - q) * 2 : q * 2; this.hand.visible = true; this.snow.visible = this.cd < .25; this.hand.position.set((this.narrow() ? .15 : .30) - a * .16, -.31 + a * .24 + Math.sin(b) * .008 * v + (this.cd > .3 ? -.08 : 0), -.62 - a * .22).applyMatrix4(cam.matrixWorld.compose(cam.position, cam.quaternion, new THREE.Vector3(1, 1, 1))); this.hand.quaternion.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.55 - a * .9, -.25, .18)));
  }
  /** кинути сніжку, куди дивишся */
  toss() { if (!this.on || this.cd > 0 || this.game.ui.open) return; this.cd = .55; this.swing = 1; const cp = Math.cos(this.pitch + .07), V = 17, gy = this.game.d.city.deck(this.x, this.z)?.y || 0, b = [this.x + Math.sin(this.h) * .5 - Math.cos(this.h) * .2, gy + EYE - .12, this.z + Math.cos(this.h) * .5 + Math.sin(this.h) * .2, Math.sin(this.h) * cp * V + this.vx * .5, Math.sin(this.pitch + .07) * V, Math.cos(this.h) * cp * V + this.vz * .5]; this.launch(b, true); this.onThrow(b.map(v => Math.round(v * 100) / 100)); this.game.d.audio.whoosh(9); }
  /** сніжка в повітрі: своя або сусідова */
  launch(v: number[], mine = false) { const b = this.balls.find(q => !q.on) || this.balls[0]; [b.x, b.y, b.z, b.vx, b.vy, b.vz] = v; b.on = true; b.mine = mine; b.t = 0; }
  private splat(b: Ball) { b.on = false; for (let i = 0; i < 9; i++) this.spray.emit(b.x, b.y, b.z, (Math.random() - .5) * 3 - b.vx * .06, Math.random() * 2.2, (Math.random() - .5) * 3 - b.vz * .06, .35 + Math.random() * .4, .03 + Math.random() * .05, 0, .8); this.game.d.audio.foot(.22, 1); }
  private fly(dt: number) {
    const C = this.game.d.city; for (const b of this.balls) if (b.on) { b.t += dt; b.vy -= G * dt; const x0 = b.x, z0 = b.z; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < (C.deck(b.x, b.z)?.y || 0) + .05 || b.t > 4) { this.splat(b); continue; }
      if (b.mine) { let hit = false; for (const f of this.foes()) if (Math.hypot(b.x - f.x, b.z - f.z) < f.r && b.y < f.y) { f.hit(); hit = true; break; } if (!hit) for (const m of this.people.around) if (Math.hypot(b.x - m.x, b.z - m.z) < .42 && b.y < 1.9 * m.sc) { this.tease(m); hit = true; break; } if (hit) { this.hits++; this.splat(b); continue; } }
      const L = Math.hypot(b.x - x0, b.z - z0) || 1e-4; if (b.y < 14 && C.ray(x0, z0, (b.x - x0) / L, (b.z - z0) / L, L + .1) < L + .05) this.splat(b); }
  }
  /** перехожий отримав сніжкою: обтрушується, сміється або тікає */ private t0 = 0;
  private tease(m: { x: number; z: number; run: number; fx: number; fz: number; groove?: number; idle: number; own?: unknown }) { const n = performance.now(); this.game.d.audio.chime(1); if (!m.own) { if (Math.random() < .45) { const l = Math.hypot(m.x - this.x, m.z - this.z) || 1; m.run = 1.6; m.fx = (m.x - this.x) / l; m.fz = (m.z - this.z) / l; } else m.groove = 3; } if (n - this.t0 > 4500) { this.t0 = n; const L = ['Ану, зараз віддам!', 'Йой, за комір!', 'Влучно, чорт!', 'Дядьку, вам скільки років?', 'Моя черга!', 'Файна зима, га?']; this.game.ui.speak('Перехожий', L[Math.random() * L.length | 0], 3); } }
  private render(_dt: number, playing: boolean) { this.dot.classList.toggle('on', this.on && playing); let n = 0; for (const b of this.balls) if (b.on) this.im.setMatrixAt(n++, this.m4.makeTranslation(b.x, b.y, b.z)); this.im.count = n; if (n) this.im.instanceMatrix.needsUpdate = true; if (!this.on) this.hand.visible = false; if (!this.on) this.game.avoid.delete('me'); }
}
