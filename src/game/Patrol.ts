// Пости біля дороги: машина на узбіччі, інспектор із жезлом. Їдеш швидко чи боком — просить зупинитись; пролетів — сідає на хвіст. Місця випадкові, там, де поруч із вулицею вільно; зі справжніми постами не пов'язані.
import * as THREE from 'three';
import type { Game } from './Game';
import type { People, Man } from '../map/People';
import type { Police } from './Police';
import type { Actor } from './Fleet';
import { sees } from './Driver';
import { prefs } from './Save';
import { num } from '../ui/GameHud';
import { Stuff, thing } from './stuff';

type Own = Man & { own: NonNullable<Man['own']> };
interface Spot { x: number; z: number; h: number; w: number }
/** h — напрямок руху повз пост; st: 0 чекає, 1 просить зупинитись, 2 розмова, 3 біжить до машини, 4 відпустив */
interface Post { x: number; z: number; h: number; w: number; a: Actor; m: Own; g: THREE.Group; st: number; t: number; still: number; /** перевіряє й тих, хто їде спокійно */ check: boolean; v: number; side: boolean; near: number }
const LIMIT = 50, SLACK = 62, FAST = 85, WHO = 'Сержант Гнатюк', pick = <T>(l: T[]) => l[Math.random() * l.length | 0];
const SAY = {
  wave: ['Прийміть праворуч, будь ласка!', 'Водію, до узбіччя. Каву не розхлюпайте.', 'Зупинка, зупинка! Сюди, до мене.'], drift: ['Боком і до мене! Сюди, праворуч.', 'Красиво. А тепер рівно й на узбіччя.'], calm: ['Звичайна перевірка. Прийміть праворуч.'],
  fly: ['Оце пролетів! Я аж кашкета тримав. За ним!', 'Він мене взагалі бачив? Поїхали!', 'Здуло протокол. Доганяємо!'], run: ['Не зупинився! Ну, тепер по-моєму.', 'Я ж махав! Я так гарно махав!'], back: ['Розвернувся… Ну-ну. Я запам’ятав.'],
  ok: ['Світло горить, ремінь є, очі чесні. Щасливої дороги.', 'Усе гаразд. Просто нудно тут самому стояти.', 'Документи не треба. Гарне авто, їдьте обережно.'], go: ['Їдьте. І рівніше, прошу.', 'Щасливої дороги. Стрілка праворуч від п’ятдесяти — то не ціль.'], half: ['Добре, половину. Але маму набери.'], free: ['Сміливо. Їдьте, поки я в гуморі.'], no: ['Ні. Але сказано щиро.'], poor: ['Порожній гаманець? Тоді усне попередження. Дуже усне.'],
};
export class Patrol {
  post: Post | null = null; private list: Spot[] = []; private wait = 45; private f = 0;
  constructor(private game: Game, private people: People, private police: Police) { game.mods.push({ step: dt => this.step(dt), reset: () => this.clear(), render: () => this.pose() }); }
  /** прямі відрізки вулиць, не мости, далі від перехресть і пам'ятників */
  load(e: any[]) {
    const I = this.game.d.index; for (const [, , w, , , br, , q] of e) { if (br) continue; for (let i = 2; i < q.length; i += 2) { const x0 = q[i - 2] / 10, z0 = q[i - 1] / 10, dx = q[i] / 10 - x0, dz = q[i + 1] / 10 - z0, L = Math.hypot(dx, dz); if (L < 46) continue; const n = Math.min(4, Math.floor((L - 30) / 30) + 1); for (let k = 0; k < n; k++) { const t = n === 1 ? .5 : (18 + (L - 36) * k / (n - 1)) / L, x = x0 + dx * t, z = z0 + dz * t; if (!I.places.some(p => p.k === 'm' && Math.hypot(p.x - x, p.z - z) < 70)) this.list.push({ x, z, h: Math.atan2(dx, dz), w: w / 10 }); } } }
  }
  private get every() { return prefs.police === 2 ? 35 + Math.random() * 45 : 130 + Math.random() * 120; }
  /** чи стане машина: корпус із запасом не торкається стін, стовпів, льоду й інших вулиць */
  private free(x: number, z: number, h: number) {
    const C = this.game.d.city, s = Math.sin(h), c = Math.cos(h); for (let i = -3; i <= 3; i++) for (const o of [-1, 0, 1]) { const X = x + s * i * .95 + c * o, Z = z + c * i * .95 - s * o, r = C.road(X, Z); if (r && r.edge < .05 || !r || C.onIce(X, Z)) return false; const b = C.obstacles(X, Z); for (const q of b.circles) if (q.r > 0 && Math.hypot(q.x - X, q.z - Z) < q.r + .55) return false; for (let k = 0; k < b.nSeg; k++) { const j = k * 4, ax = b.segs[j], az = b.segs[j + 1], dx = b.segs[j + 2] - ax, dz = b.segs[j + 3] - az, t = Math.max(0, Math.min(1, ((X - ax) * dx + (Z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(X - ax - dx * t, Z - az - dz * t) < .55) return false; } } return true;
  }
  /** місце попереду по ходу, поза очима; test — ближче й без черги, для перевірок */
  place(test = false): boolean {
    const g = this.game, p = g.d.car.phys, V = p.speed, dir = V > 3 ? Math.atan2(p.vx, p.vz) : p.heading, C: [number, Spot][] = []; for (const s of this.list) { const dx = s.x - p.x, dz = s.z - p.z, D = Math.hypot(dx, dz); if (D < 130 || D > 330) continue; const al = (dx * Math.sin(dir) + dz * Math.cos(dir)) / D; if (al < .72) continue; C.push([Math.random() + (1 - al) * 2, s]); } C.sort((a, b) => a[0] - b[0]);
    for (const [, s] of C.slice(0, 14)) { const f = Math.sin(s.h) * (s.x - p.x) + Math.cos(s.h) * (s.z - p.z) > 0 ? 0 : Math.PI, h = s.h + f, rx = -Math.cos(h), rz = Math.sin(h); if (!test && Math.hypot(s.x - p.x, s.z - p.z) < 240 && sees(g.d.city, p.x, p.z, s.x, s.z)) continue; for (const o of [1.35, 1.9, 2.6, 3.4]) { const x = s.x + rx * (s.w / 2 + o), z = s.z + rz * (s.w / 2 + o); if (!this.free(x, z, h)) continue; this.stand(x, z, h, s.w / 2 + o); return true; } } return false;
  }
  private stand(x: number, z: number, h: number, w: number) {
    const g = this.game, s = Math.sin(h), c = Math.cos(h), a = g.fleet.add('police', 0xffffff, x, z, h, { solid: 1, mode: 4 }), m = this.people.actor(x - s * 3.4 + c * .3, z - c * 3.4 - s * .3, h + Math.PI, .15, 0x141d33) as Own; m.sc = 1; m.own.h = h + Math.PI; this.post = { x, z, h, w, a, m, g: gear(), st: 0, t: 0, still: 0, check: Math.random() < .3, v: 0, side: false, near: 1e9 }; g.d.scene.add(this.post.g); this.pose();
  }
  private clear() { const P = this.post; if (!P) return; if (P.st === 1 || P.st === 2) this.game.duty = false; if (P.st === 2) this.game.ui.close(); this.game.fleet.remove(P.a); this.people.drop(P.m); this.drop(P); this.post = null; }
  private drop(P: Post) { this.game.d.scene.remove(P.g); }
  /** жилет і жезл ідуть за інспектором */
  private pose() { const P = this.post; if (!P) return; const m = P.m, G = P.g, b = G.children[1], u = m.up; G.position.set(m.x, .1, m.z); G.rotation.y = m.h; b.position.set(.232 + .03 * u, .80 + .95 * u, .02 + .30 * u); b.rotation.x = 2.7 - 2.55 * u; b.rotation.z = u > .5 ? Math.sin(performance.now() / 110) * .35 : 0; }
  /** гучність і бік відносно камери */
  private ear(x: number, z: number): [number, number] { const c = this.game.d.follow.cam, dx = x - c.position.x, dz = z - c.position.z, D = Math.hypot(dx, dz) || 1, e = c.matrixWorld.elements; return [1 / (1 + D / 22), (dx * e[0] + dz * e[2]) / D * .7]; }
  private say(l: string[], s = 5) { this.game.ui.speak(WHO, pick(l), s); }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys, V = p.speed, P = this.post; if (!P) { if (!prefs.police || g.busy || !this.police.ready || V < 4 && this.wait < 8) return; if ((this.wait -= dt) < 0) { this.wait = this.place() ? this.every : 5; } return; }
    const dx = p.x - P.x, dz = p.z - P.z, D = Math.hypot(dx, dz), s = Math.sin(P.h), c = Math.cos(P.h), al = dx * s + dz * c, la = Math.abs(dx * c - dz * s), to = p.vx * s + p.vz * c, m = P.m; P.t += dt; P.near = Math.min(P.near, D);
    if (P.st !== 3 && (D > 400 || !prefs.police || this.police.on || P.st === 0 && P.t > 90 && D > 120 && !sees(g.d.city, p.x, p.z, P.x, P.z)) || P.st === 4 && D > 130) { this.clear(); this.wait = this.every; return; }
    if (P.st === 0) { /* проводжає поглядом */ if (D < 60) m.own.h = Math.atan2(p.x - m.x, p.z - m.z); const mine = la < P.w * 2 + 3 && Math.abs(to) > V * .8; if (g.busy || !mine || D > 95 || to * al > 0 || g.d.city.onDeck) return; const kmh = V * 3.6, drift = p.drifting && V > 5; if (kmh > SLACK || drift || P.check && kmh > 15 && D < 55) this.wave(P, kmh, drift, to > 0); return; }
    if (P.st === 1) {
      const past = (P.side ? al : -al), kmh = V * 3.6; P.v = Math.max(P.v, kmh); m.own.h = Math.atan2(p.x - m.x, p.z - m.z); P.still = V < .9 && D < 30 ? P.still + dt : 0; if (P.still > .9) { this.talk(P); return; }
      if (past > 6 && kmh > FAST) { this.chase(P, SAY.fly); return; } if (past > 20 && V > 5 || past > 34) { this.chase(P, SAY.run); return; } if (past < 0 && D > P.near + 60) { this.say(SAY.back); this.let(P); } else if (P.t > 45) this.let(P); return;
    }
    if (P.st === 2) { m.own.h = Math.atan2(p.x - m.x, p.z - m.z); if (V > 5 && D > 12) { g.ui.close(); this.chase(P, SAY.run); } return; }
    if (P.st === 3 && (Math.hypot(m.x - m.own.x, m.z - m.own.z) < .5 || P.t > 1.6)) { const { x, z, h } = P.a; this.post = null; g.fleet.remove(P.a); this.people.drop(m); this.drop(P); this.wait = this.every; g.duty = false; if (!g.busy) this.police.begin(1, false, { x, z, h }); }
  }
  private wave(P: Post, kmh: number, drift: boolean, side: boolean) { const g = this.game, s = Math.sin(P.h), c = Math.cos(P.h), k = side ? -1 : 1, m = P.m; P.st = 1; P.t = P.still = 0; P.v = kmh; P.side = side; P.near = 1e9; P.check = P.check && kmh <= SLACK && !drift; g.duty = true; P.a.mode = 2; /* виходить до краю дороги назустріч */ m.own.x = P.x + s * k * 4.6 + c * 1.0; m.own.z = P.z + c * k * 4.6 - s * 1.0; m.own.v = 2.6; m.own.up = 1; this.say(P.check ? SAY.calm : drift ? SAY.drift : SAY.wave, 5); const [v, q] = this.ear(P.x, P.z); g.d.audio.whoop(Math.min(1, v * 2.2), q); }
  /** біжить до машини, вона вмикає сирену */
  private chase(P: Post, l: string[]) { const c = Math.cos(P.h), s = Math.sin(P.h); P.st = 3; P.t = 0; P.a.mode = 2; P.m.own.up = 0; P.m.own.v = 4.6; P.m.own.x = P.x + c * 1.35 + s * .3; P.m.own.z = P.z - s * 1.35 + c * .3; this.say(l, 5); }
  private let(P: Post) { P.st = 4; P.t = 0; P.a.mode = 4; P.m.own.up = 0; P.m.own.v = 1.25; this.game.duty = false; this.police.rest(40); }
  private talk(P: Post) {
    { /* гучна музика — не порушення, але спитати він мусить */ const R = this.game.d.audio.radio, t = R.track; if (R.playing && !R.muted && (R.sub > 1 || prefs.win)) this.game.ui.speak(WHO, Math.random() < .5 ? 'Зробіть тихіше. Або дайте назву треку.' : t?.n ? `«${t.n}»? Запишу. Для протоколу, звісно.` : 'Бас у вас такий, що мій жезл сам махає.', 5); }
    const g = this.game, over = P.v - LIMIT, bad = !P.check, fine = bad ? Math.max(50, Math.min(400, Math.round(over / 10) * 50)) : 0, poor = g.save.d.money < fine; P.st = 2; P.m.own.up = 0; P.m.own.v = 1.5; const p = g.d.car.phys, a = p.heading; /* підходить до вікна водія */ P.m.own.x = p.x + Math.cos(a) * 1.75 + Math.sin(a) * .3; P.m.own.z = p.z - Math.sin(a) * 1.75 + Math.cos(a) * .3; g.d.audio.chime(1);
    const end = (paid: number, l: string[]) => { if (this.post !== P || P.st !== 2) return; if (paid) g.save.pay(-paid); g.save.flag('cop_stop', g.save.flag('cop_stop') + 1); this.say(l, 5); this.let(P); }; if (!bad) { g.ui.card(`<small>${WHO}</small><h2>Перевірка</h2><p>Добрий день. Куди їдемо?</p>`, [{ t: 'По каву', k: 'main', on: () => end(0, SAY.ok) }, { t: 'Просто катаюсь', on: () => end(0, SAY.ok) }], 'ask cop'); return; }
    const show = (t: string, first: boolean) => g.ui.card(`<small>${WHO}</small><h2>${Math.round(P.v)} км/год, штраф ${num(fine)} ₴</h2><p>${t}</p>`, poor ? [{ t: 'Зрозумів, їду рівно', k: 'main', on: () => end(0, SAY.go) }] : [{ t: `Заплатити ${num(fine)} ₴`, k: 'main', on: () => end(fine, SAY.go) }, ...(first ? [{ t: 'Попросити по-людськи', on: () => { const r = Math.random(); if (r < .4) end(Math.round(fine / 2), SAY.half); else if (r < .6) end(0, SAY.free); else show(SAY.no[0], false); } }] : [])], 'ask cop'); show(poor ? SAY.poor[0] : 'Дякую, що зупинились. Тут можна п’ятдесят, і бажано носом уперед.', true);
  }
}
/** світловідбивний жилет і смугастий жезл */
function gear() {
  const G = new THREE.Group(), v = new Stuff(), L = 0xc6e02a, W = 0xe8ecef; const ring = (r: number, h: number, y: number, c: number, k = 0) => v.put(new THREE.CylinderGeometry(r * .985, r, h, 16, 1, true).scale(1, 1, .74).translate(0, y + h / 2, .002), c, k); ring(.226, .44, .96, L); ring(.231, .045, 1.05, W, 7); ring(.229, .045, 1.24, W, 7); for (const s of [-1, 1]) v.box(.05, .03, .29, s * .10, 1.40, 0, L);
  const b = new Stuff(); b.cyl(.014, .14, 0, -.05, 0, 0x15161a); for (let i = 0; i < 4; i++) b.cyl(.021, .085, 0, .09 + i * .085, 0, i % 2 ? 0xf4f4f4 : 0xd21f1f, i % 2 ? 0 : 3); G.add(thing(v), thing(b)); return G;
}
