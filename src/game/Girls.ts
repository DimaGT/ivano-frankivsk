// Нічні пасажирки: біля закладів і на ОККО стоять дорослі дівчата, вбрані на вечірку. Зупинився поруч — підходять до вікна й просяться до іншого закладу. У дорозі балакають, мають настрій і забаганки.
// Висадити можна будь-коли: на місці виходять самі, а на ходу спрацьовує катапульта з парасолькою (усі приземляються на ноги).
import * as THREE from 'three';
import type { Game } from './Game';
import type { Guest } from './Guest';
import type { Events } from './Events';
import type { Jobs } from './Jobs';
import { type Man, type People } from '../map/People';
import { GIRLS, WISH, type Girl, type Mood } from './girlsay';
import { Clubs } from './Clubs';
import { Stuff, thing } from './stuff';
import { esc, num } from '../ui/GameHud';

type Own = Man & { own: NonNullable<Man['own']> }; type Wish = keyof typeof WISH;
/** заклад: куди просяться (родовий), точка перед дверима, напрям від стіни; w — як часто туди хочуть */
export interface Venue { id: string; n: string; to: string; x: number; z: number; nx: number; nz: number; w: number }
const TO: Record<string, [string, string, number]> = { 'POVERH': ['poverh', 'до «Поверха»', 1.6], 'NIDO': ['nido', 'до NIDO', 1.4], 'ГОСТ бар': ['gost', 'до «Госта»', 1.6], 'Vinoteka': ['vino', 'у винотеку', 1.4], 'Далі буде': ['bude', 'у «Далі буде»', 1], 'Шампанерія': ['champ', 'у «Шампанерію»', 1.2], 'MONO BAR': ['mono', 'у MONO BAR', 1], 'Kurultai': ['kur', 'до Kurultai', 1], 'БЛУД': ['blud', 'у «Блуд»', 1] };
const pick = <T,>(l: readonly T[]) => l[Math.random() * l.length | 0], clamp = (v: number) => Math.max(0, Math.min(1, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Girls {
  venues: Venue[] = []; /** поїздка: хто їде, куди, настрій 0–100 */ ride: { who: Girl[]; to: Venue; from: Venue; mood: number; m: number; need: number; t: number; talk: number; said: string[]; wish: { k: Wish; t: number; v: number } | null; wished: number; goal?: [number, number] } | null = null;
  private cur: Venue | null = null; folk: { m: Own; g: Girl; x: number; z: number; h: number }[] = []; private st: 'wait' | 'come' | 'ask' | 'board' = 'wait'; private stT = 0; private still = 0; private cool = new Map<string, number>(); private T = 0; private f = 0; private gone: { m: Own; t: number }[] = []; private fly: { m: Own; t: number; T: number; a: number[]; b: number[]; h: number; u: THREE.Mesh; g: Girl }[] = [];
  private el = document.createElement('div'); private slowT = 0; private idleT = 0; private spin = 0; private ph = 0; private hitT = 0; private driftT = 0; private wasAir = false; private shown = '';
  constructor(private game: Game, private people: People, private guest: Guest, private jobs: Jobs, private events: Events, private police: { on: boolean }, private low: () => boolean) {
    const I = game.d.index as any; const club = (i: number, to: string, w: number) => { const P = Clubs.list[i]; this.venues.push({ id: P.id, n: P.n, to, x: P.x, z: P.z, nx: P.nx, nz: P.nz, w }); }; club(0, 'в «Ельдорадо»', 3); club(1, 'до YOKI', 3); club(2, 'у «Міксологію»', 3);
    for (const [n, x, z, nx, nz] of (I.fronts || []) as [string, number, number, number, number][]) { const t = TO[n]; if (t) this.venues.push({ id: t[0], n, to: t[1], x, z, nx, nz, w: t[2] }); }
    this.venues.push({ id: 'okko', n: 'ОККО', to: 'на ОККО по каву', x: 1379, z: 745.2, nx: 0, nz: 1, w: .5 });
    this.el.id = 'girls'; this.el.innerHTML = '<b></b><div><i></i></div><button></button>'; document.querySelector('#top')!.insertBefore(this.el, document.querySelector('#quest')); this.el.querySelector('button')!.onclick = () => this.kick();
    game.mods.push({ step: dt => this.step(dt), render: () => this.draw(), key: c => c === 'Backspace' && this.ride && !game.ui.open ? (this.kick(), true) : false, reset: () => { if (this.st !== 'wait') this.back(); for (const q of this.fly) { game.d.scene.remove(q.u); people.drop(q.m); } this.fly = []; } });
    events.onHonk.push(() => { const r = this.ride; if (!r) return; if (r.wish?.k === 'horn') r.wish.v++; else if (r.wish?.k === 'calm') this.wishEnd(false); else this.say('horn', .35); });
  }
  /** місце зайняте чужою справою */ private get busy() { return this.game.busy || this.jobs.on || this.police.on; }
  private at(V: Venue, a: number, b: number): [number, number] { return [V.x + V.nz * a + V.nx * b, V.z - V.nx * a + V.nz * b]; }
  /** точка на дорозі, куди веде стрілка */ private stop(V: Venue): [number, number] { const [x, z] = this.game.d.road(V.x + V.nx * 4, V.z + V.nz * 4, '', 3, 60); return Math.hypot(x - V.x, z - V.z) < 60 ? [x, z] : [V.x + V.nx * 7, V.z + V.nz * 7]; }
  // ---- біля закладу ----
  private near() {
    const p = this.game.d.car.phys; let b: Venue | null = null, d = 75; for (const V of this.venues) { const D = Math.hypot(V.x - p.x, V.z - p.z) - (V === this.cur ? 15 : 0); if (D < d) { d = D; b = V; } }
    if (b !== this.cur && this.st !== 'board') { this.clear(); this.cur = b; if (b && !this.ride && !this.jobs.on && (this.cool.get(b.id) || 0) < this.T) this.crowd(b); } else if (b && !this.folk.length && !this.ride && !this.jobs.on && this.st === 'wait' && (this.cool.get(b.id) || 0) < this.T && Math.hypot(b.x - p.x, b.z - p.z) > 34) this.crowd(b);
  }
  /** де можна стати, щоб помітили: у пішохідній зоні — з найближчої дороги */ private reach = 19;
  private crowd(V: Venue) {
    if (!this.people['ways'].length) return; { const [x, z] = this.stop(V); this.reach = Math.max(19, Math.min(56, Math.hypot(x - V.x, z - V.z) + 5)); } const l = [...GIRLS].sort(() => Math.random() - .5).slice(0, this.low() ? 2 : 2 + (Math.random() < .5 ? 1 : 0)), base = V.id === 'okko' ? [0, 1.6] : [V.id === 'club' ? 5.4 : 2.6, 2.4];
    l.forEach((g, i) => { const [x, z] = this.at(V, base[0] + (i - 1) * .85, base[1] + (i % 2) * .55), h = Math.atan2(V.nx, V.nz) + (i - 1) * -.7, m = this.people.actor(x, z, h, g.seed, g.coat) as Own; m.own.h = h; m.own.dance = .35 + Math.random() * .4; m.sc = .95 + i * .015; this.folk.push({ m, g, x, z, h }); });
  }
  private clear() { for (const q of this.folk) this.people.drop(q.m); this.folk = []; this.st = 'wait'; this.still = 0; }
  /** відійшли назад на своє місце */ private back() { for (const q of this.folk) Object.assign(q.m.own, { x: q.x, z: q.z, h: q.h, v: 1.25, up: 0, dance: .4 }); this.st = 'wait'; this.still = -3; if (this.game.ui.open && this.card) this.game.ui.close(); this.card = false; } private card = false;
  private beside(i: number): [number, number, number] { const p = this.game.d.car.phys, s = Math.sin(p.heading), c = Math.cos(p.heading), u = -1.75 - (i === 2 ? .75 : 0), v = [.35, -.65, -.1][i]; return [p.x + c * u + s * v, p.z - s * u + c * v, Math.atan2(c, -s)]; }
  private dest(V: Venue) { const l = this.venues.filter(q => { const d = Math.hypot(q.x - V.x, q.z - V.z); return q !== V && q.id !== 'okko' && d > 190; }); let s = 0; for (const q of l) s += q.w * (this.game.save.flag('gv_' + q.id) ? 1 : 1.6); let r = Math.random() * s; for (const q of l) if ((r -= q.w * (this.game.save.flag('gv_' + q.id) ? 1 : 1.6)) <= 0) return q; return l[0]; }
  private ask() {
    const g = this.game, V = this.cur!, G = this.folk.map(q => q.g), to = this.dest(V), n = G.length; this.st = 'ask'; this.card = true; const t = pick(G[0].say.hi); g.ui.speak(G[0].n, `${t} Нам ${to.to}.`, 6);
    g.ui.card(`<small>${esc(V.n)}</small><h2>${esc(G.map(q => q.n).join(', '))}</h2><p>Просяться ${esc(to.to)}. ${n === 2 ? 'Двоє' : 'Троє'}, настрій святковий, тримаються за ручку.</p>`, [{ t: 'Сідайте', k: 'main', on: () => { this.card = false; this.st = 'board'; this.stT = 0; this.to = to; } }, { t: 'Не сьогодні', on: () => { this.card = false; g.ui.speak(G[0].n, pick(G[0].say.no), 3); this.cool.set(V.id, this.T + 45); this.back(); } }], 'ask');
  }
  private to: Venue | null = null;
  // ---- поїздка ----
  private go() {
    const g = this.game, V = this.cur!, to = this.to!, who = this.folk.map(q => q.g); this.clear(); const [x, z] = this.stop(to); this.ride = { who, to, from: V, mood: 60, m: 0, need: Math.hypot(to.x - V.x, to.z - V.z) * .7, t: 0, talk: 7, said: [], wish: null, wished: 0 }; this.guest.party(who); g.goTo(x, z, to.n); this.ph = g.d.car.phys.heading; this.spin = this.slowT = this.idleT = 0; g.d.audio.thump(.6); this.say('sit');
    if (!g.save.flag('girls')) { g.save.flag('girls', 1); g.d.hud.toast(g.d.ctl.touch ? 'Висадити можна будь-коли: кнопка вгорі' : 'Висадити можна будь-коли: Backspace', 'good'); }
  }
  /** репліка: говорить випадкова з тих, хто їде */ say(w: Mood, chance = 1, force = false) {
    const r = this.ride, g = this.game; if (!r || !force && g.ui.talking || Math.random() > chance) return false; const l = r.who.flatMap(q => q.say[w].map(t => [q.n, t] as [string, string])), f = l.filter(q => !r.said.includes(q[1])), q = pick(f.length ? f : l); r.said.push(q[1]); if (r.said.length > 24) r.said.shift(); g.ui.speak(q[0], q[1], Math.max(2.8, q[1].length * .07)); r.talk = 9 + Math.random() * 8; const c = g.d.car.model.interior.cabin; c.paxLook = 1; setTimeout(() => { c.paxLook = 0; }, 2400); return true;
  }
  private feel(v: number) { const r = this.ride; if (r) r.mood = Math.max(0, Math.min(100, r.mood + v)); }
  /** висадити просто зараз */
  kick() {
    const r = this.ride, g = this.game, p = g.d.car.phys; if (!r) return; const fast = p.speed > 3.2, l = r.who, S = this.jobs.side([p.x, p.z]); this.say(fast ? 'fly' : 'out', 1, true); this.end(); this.cool.set(r.to.id, this.T + 40);
    l.forEach((G, i) => { if (!fast) { const [x, z] = this.beside(i), m = this.people.actor(x, z, S.face, G.seed, G.coat) as Own; m.own.x = S.mx + (i - 1) * .9; m.own.z = S.mz + (i % 2) * .7; m.own.h = Math.atan2(p.x - m.own.x, p.z - m.own.z); m.own.up = 1; m.own.v = 1.9; this.gone.push({ m, t: 14 }); return; }
      const ah = 3.1 + (i * .9 + 5) / Math.max(4, p.speed), q = this.jobs.side([p.x + p.vx * ah, p.z + p.vz * ah]) /* уперед за ходом: політ видно з-за керма */, m = this.people.actor(p.x, p.z, p.heading, G.seed, G.coat) as Own, u = this.brolly(i); g.d.scene.add(u); this.fly.push({ m, t: -i * .28, T: 3.1 + i * .25, a: [p.x, p.z], b: [q.mx, q.mz], h: 7.5 + i * 1.2, u, g: G }); });
    if (fast) { g.d.audio.whoosh(30); g.d.audio.clang(2); g.d.follow.kick(.05); g.d.hud.toast('Катапульта! Парасольки видано', 'combo'); } else g.d.audio.thump(.5);
  }
  private brolly(i: number) { const s = new Stuff(), c = [0xff4fa0, 0xffd23a, 0x9b4dff][i % 3]; for (let k = 0; k < 8; k++) { const g = new THREE.ConeGeometry(.78, .34, 1, 1, true, k * Math.PI / 4, Math.PI / 4).translate(0, 2.42, 0); s.put(g, k % 2 ? 0xffffff : c, 7); } s.cyl(.015, .95, 0, 1.6, 0, 0x2a2a2e); const m = thing(s); m.visible = false; return m; }
  private end() { this.ride = null; this.guest.seat(0); this.game.stopGoal(); this.slowT = 0; }
  private arrive() {
    const r = this.ride!, g = this.game, V = r.to, ok = r.mood >= 45, S = g.save; const cheat = r.m < r.need, D = Math.hypot(V.x - r.from.x, V.z - r.from.z), n = (S.flag('grides') || 0) + (cheat ? 0 : 1), vip = n >= 12 ? 1.5 : n >= 5 ? 1.25 : 1, v = cheat ? 20 : Math.round((60 + D * .06) * (.5 + r.mood / 80) * vip / 5) * 5; this.say(ok ? 'thanks' : 'meh', 1, true); this.end();
    r.who.forEach((G, i) => { const [x, z] = this.beside(i), m = this.people.actor(x, z, 0, G.seed, G.coat) as Own; const [a, b] = this.at(V, (i - 1) * .5, .8); Object.assign(m.own, { x: a, z: b, v: 1.7, up: i === 0 ? 1 : 0 }); this.gone.push({ m, t: 22 }); }); g.d.audio.thump(.5); this.cool.set(V.id, this.T + 50); this.cur = V;
    S.pay(v); g.d.hud.toast(cheat ? `Телепортом нечесно, але тримай +${v} ₴` : `Настрій ${Math.round(r.mood)}%: +${num(v)} ₴`, 'rec'); g.d.audio.chime(ok ? 7 : 3); if (cheat) return; S.flag('grides', n); if (n === 5) g.d.hud.toast('Свій водій: чайові більші на чверть', 'big'); if (n === 12) g.d.hud.toast('VIP-водій: чайові в півтора раза', 'big');
    if (!S.flag('gv_' + V.id)) { S.flag('gv_' + V.id, 1); const L = this.venues.filter(q => q.id !== 'okko'), k = L.filter(q => S.flag('gv_' + q.id)).length; setTimeout(() => g.d.hud.toast(`Барна карта міста: ${k} з ${L.length}`, 'good'), 2600); if (k === L.length && S.pay(1500, 'barmap')) setTimeout(() => { g.d.hud.toast('Барну карту зібрано! +1500 ₴', 'big'); g.d.audio.chime(9); }, 5200); }
  }
  // ---- забаганки ----
  private wishStart() { const r = this.ride!, k = pick(Object.keys(WISH) as Wish[]), W = WISH[k]; r.wish = { k, t: W.T, v: 0 }; r.wished++; this.spin = 0; this.game.ui.speak(r.who[0].n, W.s, 4.5); r.talk = 12; }
  private wishEnd(ok: boolean) { const r = this.ride, w = r?.wish; if (!r || !w) return; r.wish = null; this.feel(ok ? 22 : -10); this.game.ui.speak(r.who[0].n, WISH[w.k][ok ? 'ok' : 'no'], 4); r.talk = 10; this.game.d.audio.chime(ok ? 6 : 0); if (ok) { this.game.save.pay(40); this.game.d.hud.toast('Забаганку виконано +40 ₴', 'rec'); } }
  private wish(dt: number) {
    const w = this.ride!.wish!, g = this.game, p = g.d.car.phys; w.t -= dt; if (w.k === 'spin') { if (this.spin > 6.1) return this.wishEnd(true); } else if (w.k === 'horn') { if (w.v >= 3) return this.wishEnd(true); } else if (w.k === 'calm') { if (p.impact > 1.5 || p.drifting && p.speed > 5) return this.wishEnd(false); if (w.t < .1) return this.wishEnd(true); } else { w.v = p.drifting ? w.v + p.speed * dt : 0; if (w.v > 60) return this.wishEnd(true); } if (w.t < 0) this.wishEnd(false);
  }
  // ---- щокроку ----
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys, V = p.speed; this.T += dt; if (this.f++ % 20 === 0) this.near(); this.air(dt); for (const q of [...this.gone]) if ((q.t -= dt) < 0 || q.t < 8 && Math.hypot(q.m.x - q.m.own.x, q.m.z - q.m.own.z) < .4) { this.people.drop(q.m); this.gone.splice(this.gone.indexOf(q), 1); }
    if (this.ride) { this.drive(dt); return; } if (!this.cur || !this.folk.length) return; if (this.busy && this.st !== 'wait') { this.back(); return; }
    const D = Math.hypot(this.folk[0].x - p.x, this.folk[0].z - p.z); if (this.st === 'wait') { const r = this.cur.id === 'okko' ? 24 : this.reach; for (const q of this.folk) { /* помахали здалеку */ q.m.own.up = D < 40 && D > r - 4 && V < 14 && q === this.folk[0] ? 1 : 0; } this.still = D < r && V < .9 && !g.away /* водій пішки: до порожньої машини не йдуть */ && !this.busy && !g.ui.open ? this.still + dt : Math.min(0, this.still + dt); if (this.still > .7) { this.st = 'come'; this.stT = 0; for (const q of this.folk) { q.m.own.v = D > 24 ? 3.6 : 2.5; q.m.own.dance = 0; q.m.own.up = 0; } } return; }
    this.stT += dt; if (V > 1.8) { if (this.st === 'ask' || this.st === 'come' || this.st === 'board') this.cool.set(this.cur.id, this.T + 6); this.back(); return; } let far = 0; this.folk.forEach((q, i) => { const [x, z, h] = this.beside(i), o = q.m.own; const bx = this.st === 'board' ? .35 : 0; o.x = x + Math.sin(h) * bx; o.z = z + Math.cos(h) * bx; o.h = h; o.dance = this.st === 'ask' ? .25 : 0; far = Math.max(far, Math.hypot(q.m.x - o.x, q.m.z - o.z)); });
    if (this.st === 'come') { if ((far < .7 || this.stT > 17) && !g.ui.open && !g.ui.talking) this.ask(); } else if (this.st === 'board' && (this.stT > .9 && far < .8 || this.stT > 3)) this.go(); else if (this.st === 'ask' && !g.ui.open) { this.card = false; this.back(); }
  }
  private drive(dt: number) {
    const r = this.ride!, g = this.game, p = g.d.car.phys, V = p.speed; if (this.jobs.on) { this.end(); return; } r.t += dt; r.m += V * dt; r.talk -= dt; this.hitT -= dt; const dh = wrap(p.heading - this.ph); this.ph = p.heading; this.spin = p.drifting || V < 6 && p.wheelW > 25 ? this.spin + Math.abs(dh) : Math.max(0, this.spin - dt * 2);
    if (p.impact > 2.2 && this.hitT < 0) { this.hitT = 1.6; this.feel(-Math.min(20, 3 + p.impact * 1.3)); this.say('hit', .8); } if (p.drifting && V > 6) { this.feel(dt * 3.2); this.driftT += dt; if (this.driftT > 1.4) { this.driftT = -7; this.say('drift', .8); } } else this.driftT = Math.min(this.driftT + dt, 0); if (this.wasAir && !p.air && p.land > 1.5) { this.feel(10); this.say('jump'); } this.wasAir = p.air;
    if (this.spin > 6.6 && r.wish?.k !== 'spin') { this.spin = 0; this.feel(5); this.say('spin', .7); } this.idleT = V < .6 ? this.idleT + dt : 0; if (this.idleT > 13) { this.idleT = -15; this.feel(-4); this.say('idle'); } this.slowT = V > .6 && V < 6.5 ? this.slowT + dt : Math.max(0, this.slowT - dt); if (this.slowT > 14) { this.slowT = -12; if (r.wish?.k !== 'calm') { this.feel(-4); this.say('slow'); } }
    if (r.wish) { this.wish(dt); if (!this.ride) return; } else if (r.wished < 2 && r.t > 14 + r.wished * 34 && !g.ui.talking && !this.busy && V > 4) this.wishStart(); else if (r.talk < 0 && !g.ui.talking) { if (this.police.on) this.say('cops'); else this.say(V > 27 ? 'fast' : 'chat'); }
    const D = Math.hypot(r.to.x - p.x, r.to.z - p.z), [x, z] = r.goal ||= this.stop(r.to); if (V < 1.4 && !this.busy && (D < 24 || Math.hypot(x - p.x, z - p.z) < 14)) this.arrive();
  }
  /** політ під парасолькою */
  private air(dt: number) { for (const q of [...this.fly]) { q.t += dt; const k = clamp(q.t / q.T), m = q.m; /* угору швидко, вниз помалу */ const y = k < .3 ? Math.sin(k / .3 * Math.PI / 2) : 1 - ((k - .3) / .7) ** 1.25, e = k * k * (3 - 2 * k); m.x = m.own.x = q.a[0] + (q.b[0] - q.a[0]) * e; m.z = m.own.z = q.a[1] + (q.b[1] - q.a[1]) * e; m.y = Math.max(0, y) * q.h; m.own.up = 1; m.own.dance = .8; q.u.visible = k > .24; q.u.position.set(m.x + .1, m.y + .15, m.z); const s = clamp((k - .24) * 9); q.u.scale.set(s, 1, s); q.u.rotation.set(Math.sin(q.t * 3) * .12, q.t * .8, Math.cos(q.t * 2.6) * .12); if (k < 1) continue; m.y = 0; m.own.dance = 0; const p = this.game.d.car.phys; m.own.h = Math.atan2(p.x - m.x, p.z - m.z); this.game.d.scene.remove(q.u); q.u.geometry.dispose(); this.fly.splice(this.fly.indexOf(q), 1); this.gone.push({ m, t: 16 }); if (!this.game.ui.talking) this.game.ui.speak(q.g.n, pick(q.g.say.out), 4); } }
  private draw() {
    const r = this.ride, t = r ? (r.wish ? WISH[r.wish.k].t + ' ' + Math.ceil(r.wish.t) + ' с' : r.who.map(q => q.n).join(', ') + ' → ' + r.to.n) + '|' + Math.round(r.mood) : ''; if (t === this.shown) return; this.shown = t; this.el.classList.toggle('on', !!r); if (!r) return; const [b, i, k] = [this.el.children[0], this.el.children[1].firstElementChild as HTMLElement, this.el.children[2]]; b.textContent = t.split('|')[0]; i.style.width = r.mood + '%'; this.el.dataset.k = r.mood < 35 ? 'low' : ''; k.textContent = this.game.d.ctl.touch ? 'Висадити' : 'Висадити ⌫';
  }
}

