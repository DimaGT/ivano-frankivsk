// Разом: чат, підсісти в чуже авто, покатати на санках, походити поруч пішки, сніжки й квач. Погоду в кімнаті тримає server/rooms.mjs: хто де сидить, вирішує він, і лише після згоди водія.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import type { People } from '../map/People';
import type { Spray } from '../atmosphere/TireTrails';
import { code, type Ride, type Pal } from './Ride';
import { API } from './Cloud';
import { Walk } from '../game/Walk';
import { Sled, GEAR, GEARS, type Gear, type Hook } from '../game/Tow';
import { prefs } from '../game/Save';
import { esc } from '../ui/GameHud';

/** лайка в чаті: перевіряємо слова, а не весь рядок, щоб «рахую» й «твої бали» проходили */
const FOUL = /(^|НА|ПО|О|НІ|НЕ|ДО|ВИ|АНІ)ХУ[ЙЄЯЕЇІ]|^ХУЛ[ОЬИ]|П[ІИЇ]ЗД|(^|НА|ВИ|ЗА|ДО|ПО|ПРО|ПІД|УЇ|З|ВІД|РОЗ|ОТ)[ЄЕЇ]Б(А|Л|У|Н|И|Е|$)|ЙОБ|^БЛЯ(Т|Д|$)|^СУ[КЧ][АИО]?$|^СУЧК|КУРВ|ГАНДОН|ЗАЛУП|МУДАК|МУДИЛ|П[ІИ]Д[ОА]Р|ШЛЮХ|ГІВН|^СРА[КТ]|НІГГЕР|ГІТЛЕР|FUCK|CUNT|SHIT|BITCH|NIGG|HITLER|SUKA|BLYA|PIZD|HUILO/, LAT: Record<string, string> = { A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', I: 'І', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', Y: 'У', 0: 'О', 3: 'З', 6: 'Б', Ы: 'И', Ё: 'Е', '@': 'А' };
export const rude = (t: string) => t.toUpperCase().replace(/(?<=(?:^|[^\p{L}])\p{L})[\s.*_-]+(?=\p{L}(?:[^\p{L}]|$))/gu, '').split(/[^\p{L}\d@]+/u).some(w => FOUL.test(w) || FOUL.test([...w].map(c => LAT[c] || c).join('')));

const damp = THREE.MathUtils.damp, NPC = ['Оля', 'Пані Стефа'], SAY = ['Швидше, швидше!', 'Йой, мамо!', 'Тільки не в замет!', 'Ще кружечок!', 'Гей, я лечу!'], OUCH = ['Повний комір снігу. Файно!', 'Ого, як крутонуло! Давай ще.', 'Я ж казала: тримай рівніше!'];
export class Together {
  walk: Walk; /** розмова пішки: Dance.ts */ talk: () => boolean = () => false; private box = document.createElement('div'); private log: HTMLElement; private inp: HTMLInputElement; private mute = new Set<string>(); private sleds = new Map<number, Sled>(); private npc: Sled | null = null; private npcGear = ''; private d = { x: 0, z: 0, h: 0, y: 0 }; private yaw = 0; private up = .12; private cab = false; private idle = 9; private f = 0; private paid = 0; private lean = 0; private leanT = 0; private tagT = 0; tag = 0; private ask = 0; private said = 0; private shown = false;
  constructor(private game: Game, private ride: Ride, private people: People, private spray: Spray, private narrow: () => boolean, private hide: (v: boolean) => void) {
    const w = this.walk = new Walk(game, people, spray, narrow); w.onFoot = on => { ride.send({ k: 'foot', on }); game.eyes = on ? (x, y) => w.turn(x, y) : null; if (on) this.dropNpc(); }; w.onThrow = v => ride.send({ k: 'ball', v }); w.foes = () => [...ride.pals.values()].filter(p => !p.d).map(p => ({ x: p.foot ? p.fx : p.a.x, z: p.foot ? p.fz : p.a.z, y: p.foot ? 1.9 : 1.7, r: p.foot ? .5 : 1.5, hit: () => { game.d.audio.chime(2); game.d.hud.toast(`Влучно: ${p.n}!`, 'good'); } }));
    this.box.id = 'chat'; this.box.innerHTML = '<ul aria-live="polite"></ul><input maxlength="120" placeholder="Напиши друзям…" aria-label="Повідомлення в чат" enterkeyhint="send" autocomplete="off">'; document.querySelector('#hud')!.append(this.box); this.log = this.box.querySelector('ul')!; this.inp = this.box.querySelector('input')!;
    this.inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { const t = this.inp.value.trim(); this.inp.value = ''; this.inp.blur(); if (t) this.say(t); } else if (e.key === 'Escape') this.inp.blur(); }; this.inp.onblur = () => this.box.classList.remove('on');
    ride.onMsg = m => this.msg(m); ride.onPal = (p, gone) => { if (gone) this.unsled(p.id); else this.fit(p); }; ride.onRoom = on => { if (!on) { this.tag = 0; for (const id of [...this.sleds.keys()]) this.unsled(id); if (game.away === 'ride' || game.away === 'tow') this.land(null); this.log.innerHTML = ''; game.tip('tag', ''); } this.box.classList.toggle('room', on); }; ride.mine = () => w.on ? [w.x, w.z, w.h, w.vx, w.vz, 0, 0, game.d.city.deck(w.x, w.z)?.y || 0] : null; game.garage.on('tow', () => this.solo()); ride.gear = () => GEAR.indexOf(this.gear as Gear) + 1;
    game.mods.push({ step: dt => this.step(dt), render: (dt, p) => this.render(dt, p), key: c => this.key(c), reset: () => { for (const s of this.sleds.values()) s.place(this.own()); if (this.npc) this.npc.place(this.own()); } });
  }
  /* ---- чат ---- */
  get gear(): string { return String(this.game.garage.val('tow') || ''); }
  open() { if (!this.ride.on) { this.game.d.hud.toast('Чат працює в покатушках: Меню, Грати, З друзями'); return; } this.box.classList.add('on'); this.inp.focus(); }
  say(t: string) { if (rude(t)) { this.game.d.hud.toast('Давай без лайки', 'bad'); return; } this.ride.send({ k: 'say', t }); }
  private line(who: string, t: string, k = '') { const li = document.createElement('li'); li.className = k; li.innerHTML = (who ? `<b>${esc(who)}</b> ` : '') + esc(t); this.log.append(li); while (this.log.children.length > 7) this.log.firstChild!.remove(); setTimeout(() => li.classList.add('old'), 9000); }
  private name(id: number) { return id === this.ride.me ? 'Ти' : this.ride.pals.get(id)?.n || 'Хтось'; }
  /* ---- повідомлення кімнати ---- */
  private msg(m: any) {
    const g = this.game, H = g.d.hud, me = this.ride.me, p = this.ride.pals.get(m.id); if (m.k === 'hi') { this.tag = m.tag || 0; this.line('', `Кімната ${m.room}. ${g.d.ctl.touch ? 'Чат — у телефоні' : 'Enter — чат, F — вийти з авто'}`, 'sys'); }
    else if (m.k === 'say') { if (p && this.mute.has(p.n)) return; const t = String(m.t), ok = !rude(t); if (m.id !== me && !ok) return; this.line(m.id === me ? 'Ти' : p?.n || 'Гість', t, m.id === me ? 'me' : ''); if (p) { p.el.dataset.s = t.length > 42 ? t.slice(0, 40) + '…' : t; p.say = 4.5; g.d.audio.click(.8); } }
    else if (m.k === 'foot' && p) { p.foot = !!m.on; this.fit(p); }
    else if (m.k === 'ask' && p) { const w = m.w === 'tow' ? `хоче на буксир: ${GEARS[m.g as Gear]?.n.toLowerCase() || 'санки'}` : 'проситься до тебе в авто'; this.ask = m.id; g.d.audio.chime(2); g.ui.card(`<small>Прохання</small><h2>${esc(p.n)}</h2><p>${w}. Беремо?</p>`, [{ t: 'Не зараз', on: () => this.ans(m.id, 0) }, { t: m.w === 'tow' ? 'Чіпляйся' : 'Сідай', k: 'main', on: () => this.ans(m.id, 1) }], 'ask', 20000); }
    else if (m.k === 'no') H.toast(m.full ? 'У цьому авто вже нема місця' : `${this.name(m.id)}: не зараз`, 'bad');
    else if (m.k === 'ride') this.seat(m); else if (m.k === 'fall') { const s = this.sleds.get(m.id); s?.fall(); if (p) H.toast(`${p.n} летить у замет!`); } else if (m.k === 'lean') { const s = this.sleds.get(m.id); if (s) s.lean = Math.max(-1, Math.min(1, +m.x || 0)); }
    else if (m.k === 'ball' && Array.isArray(m.v) && m.v.length === 6) this.walk.launch(m.v);
    else if (m.k === 'tag') { const o = this.tag; this.tag = m.id; this.tagT = performance.now(); if (!m.id) { if (o) H.toast('Квач закінчився'); } else if (m.id === me) { H.toast('Ти квач! Торкнись когось бампером', 'big'); g.d.audio.chime(0); } else if (o === me) { H.toast(`${this.name(m.id)} тепер квач. +20 ₴`, 'good'); g.save.pay(20); g.d.audio.chime(5); } else H.toast(`Квач — ${this.name(m.id)}. Тікай!`, 'big'); }
  }
  private ans(id: number, ok: number) { this.ask = 0; this.ride.send({ k: 'ans', id, ok }); }
  /** хтось сів, причепився або зійшов */
  private seat(m: any) {
    const g = this.game, me = this.ride.me, H = g.d.hud, tow = m.w === 'tow'; if (m.id === me) { if (!m.d) { this.land(this.ride.pals.get(this.host) || null); return; } this.board(m.d, m.w, m.g); return; } const p = this.ride.pals.get(m.id); if (!p) return; const was = p.d; p.d = m.d; p.w = m.w || ''; p.g = m.g || ''; p.i = m.i || 0; p.foot = false; this.fit(p);
    if (m.d === me) H.toast(tow ? `${p.n} ${GEARS[m.g as Gear].on} за тобою` : `${p.n} поруч із тобою`, 'good'); else if (!m.d && was === me) H.toast(`${p.n} далі сам`);
  }
  /** показати гравця так, як він зараз є: авто, пішки, на буксирі або пасажир */
  private fit(p: Pal) {
    if (p.foot && !p.man) { p.man = this.people.actor(p.fx || p.a.x, p.fz || p.a.z, p.a.h, p.id * .173 % 1); } else if (!p.foot && p.man) { this.people.drop(p.man); p.man = null; } this.unsled(p.id); p.m.on = !p.d; if (p.d) p.a.show = false; if (p.d && p.w === 'tow' && GEARS[p.g as Gear]) { const s = new Sled(this.game, this.spray, p.g as Gear, p.id, p.n); this.sleds.set(p.id, s); }
    if (p.d === this.ride.me) this.dropNpc();
  }
  private unsled(id: number) { this.sleds.get(id)?.free(); this.sleds.delete(id); }
  /* ---- я пасажир ---- */ private host = 0;
  private board(d: number, w: string, gear: string) {
    const g = this.game, o = this.ride.pals.get(d); if (!o) return; if (this.walk.on) { this.walk.on = false; document.body.classList.remove('afoot'); g.tip('walk', ''); } this.dropNpc(); this.host = d; g.away = w === 'tow' ? 'tow' : 'ride'; g.ui.close(); this.hide(true); document.body.classList.add('guest'); Object.assign(this.d, { x: o.a.x, z: o.a.z, h: o.a.h, y: o.a.y }); this.yaw = 0; this.up = .12; this.cab = w === 'tow'; this.paid = 0; this.lean = 0;
    if (w === 'tow') { const s = new Sled(g, this.spray, gear as Gear, this.ride.me, 'я', true); s.place(this.hook(o)); this.sleds.set(this.ride.me, s); }
    g.view = (cam, dt) => this.look(cam, dt); g.eyes = (x, y) => { this.yaw -= x * .0042; this.up = Math.max(-.5, Math.min(1.1, this.up + y * .0034)); this.idle = 0; }; g.glue = () => this.glue(); g.d.hud.toast(w === 'tow' ? `Тримайся! ${g.d.ctl.touch ? 'Кермо — нахил' : 'A і D — нахил'}, F — відчепитись` : `Їдеш із ${o.n}. C — змінити вид, F — вийти`, 'big'); g.d.audio.clang(1.2);
  }
  /** зійти: своє авто чекає поруч */
  private land(o: Pal | null) { const g = this.game, x = this.d.x, z = this.d.z, h = this.d.h; this.unsled(this.ride.me); this.host = 0; g.away = ''; g.view = g.eyes = g.glue = null; document.body.classList.remove('guest'); g.tip('guest', ''); this.hide(false); const r = g.d.road(x - Math.sin(h) * 9, z - Math.cos(h) * 9, '', 5, 60); g.d.spawn(r[0], r[1], '', Math.cos(r[2] - h) < 0 ? r[2] + Math.PI : r[2]); g.d.follow.snap(); g.d.hud.toast(o ? `Дякую, ${o.n}! Далі за кермом ти` : 'Далі їдеш сам'); }
  private hook(o: Pal): Hook { const a = o.a, L = a.t === 'marsh' ? 3.4 : a.t === 'lada' || a.t === 'sam' ? 2.1 : 2.36; return { x: a.x, z: a.z, h: a.h, y: a.y, vx: a.vx, vz: a.vz, tail: L }; }
  private own(): Hook { const c = this.game.d.car, p = c.phys; return { x: p.x, z: p.z, h: p.heading, y: c.y, vx: p.vx, vz: p.vz, tail: 2.36 + Math.max(0, c.model.geo.far) }; }
  /** своє авто сховане й іде за тим, хто везе: місто, карта й звук мотора тоді рахуються як завжди */
  private glue() {
    const o = this.ride.pals.get(this.host), p = this.game.d.car.phys; if (!o) return; const a = o.a, V = Math.hypot(a.vx, a.vz); p.x = a.x; p.z = a.z; p.heading = a.h; p.vx = a.vx; p.vz = a.vz; p.speed = V; p.u = V; p.v = 0; p.r = 0; p.slip = 0; p.drifting = false; p.drift = 0; p.impact = 0; p.rearSlide = a.slide * 9; p.frontSlide = 0; const g = V < 9 ? [2.6, 1] : V < 17 ? [1.6, 2] : V < 26 ? [1.05, 3] : [.8, 4], r = 950 + V * g[0] * 260 + a.slide * 1700; p.gear = g[1]; p.rpm += (Math.min(7100, r) - p.rpm) * .12; p.throttle += ((V > 2 && a.brake < .2 ? .55 + a.slide * .4 : .05) - p.throttle) * .1; p.wheelW = p.frontW = V / .335;
  }
  private look(cam: THREE.PerspectiveCamera, dt: number) {
    const o = this.ride.pals.get(this.host); if (!o) return; const s = this.sleds.get(this.ride.me), T = s ? { x: s.x, z: s.z, h: Math.atan2(o.a.x - s.x, o.a.z - s.z), y: s.y, vx: s.vx, vz: s.vz } : { x: o.a.x, z: o.a.z, h: o.a.h, y: o.a.y, vx: o.a.vx, vz: o.a.vz }, D = this.d, R = 14; const w = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); if (Math.hypot(T.x - D.x, T.z - D.z) > 15) { D.x = T.x; D.z = T.z; } D.x = damp(D.x, T.x + T.vx / R, R, dt); D.z = damp(D.z, T.z + T.vz / R, R, dt); D.y = damp(D.y, T.y, 9, dt); D.h += w(T.h - D.h) * (1 - Math.exp(-dt * (s ? 8 : this.cab ? 12 : 4)));
    this.idle += dt; if (this.idle > 2.5) this.yaw *= Math.exp(-dt * 2); const a = D.h + this.yaw, sn = Math.sin(a), cs = Math.cos(a), hs = Math.sin(D.h), hc = Math.cos(D.h), C = this.game.d.city, first = this.cab; s?.hide(first); const fov = this.narrow() ? 76 : first ? 70 : 58, near = first ? .12 : .4; if (cam.fov !== fov || cam.near !== near) { cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); } cam.up.set(0, 1, 0);
    if (first) { const st = s && !GEARS[s.kind].seat, y = D.y + (s ? st ? 1.55 : .98 : 1.34) - (s && s.down > 0 ? Math.min(.6, s.down * .4) : 0), f = s ? -.12 : .95, l = s ? 0 : -.34; cam.position.set(D.x + hs * f + hc * l, y, D.z + hc * f - hs * l); const e = -this.up * .8 + (s ? .02 : -.02), c = Math.cos(e); cam.lookAt(cam.position.x + sn * c, y + Math.sin(e), cam.position.z + cs * c); if (s) cam.rotateZ(-s.lean * .10 + (s.down > 0 ? Math.sin(s.down * 2) * .5 : 0)); }
    else { const L = s ? 5 : 6.6, r = Math.min(L, C.ray(D.x, D.z, -sn, -cs, L + .4) - .4), y = D.y + 1.7 + this.up * 5; cam.position.set(D.x - sn * r, Math.max(D.y + .5, y), D.z - cs * r); cam.lookAt(D.x + sn * 2, D.y + .95, D.z + cs * 2); } this.game.d.follow.view = a;
  }
  /* ---- F: сісти, вийти, причепитись ---- */
  /** F зайнята авто: своїм або друга, розмови чекають */ get byCar() { return this.walk.near || this.ride.on && !!this.closest(); }
  private closest(): Pal | null { const p = this.game.d.car.phys, w = this.walk, x = w.on ? w.x : p.x, z = w.on ? w.z : p.z, R = w.on ? 4.2 : 9; let b: Pal | null = null, d = R; for (const o of this.ride.pals.values()) { if (o.d || o.foot || !o.a.show || Math.hypot(o.a.vx, o.a.vz) > 2.5) continue; const q = Math.hypot(o.a.x - x, o.a.z - z); if (q < d) { d = q; b = o; } } return b; }
  /** true — клавіша спрацювала, і передача вниз не потрібна */
  act(): boolean { if (this.walk?.hold) return true;
    const g = this.game, p = g.d.car.phys; if (g.away === 'ride' || g.away === 'tow') { this.ride.send({ k: 'off' }); return true; } if (this.walk.on && this.walk.act()) return true; const o = this.closest(); if (o && (this.walk.on || p.speed < 1.2)) { this.offer(o); return true; } if (this.walk.on) { if (!this.talk()) g.d.hud.toast('Підійди до авто або до людей'); return true; } if (p.speed > 1.2 || g.busy) return false; if (this.npc) { this.choose(); return true; } return this.walk.out();
  }
  /** причеп порожній: вийти чи покатати Олю */ private choose() { const k = this.gear as Gear; this.game.ui.card(`<small>Причеплено ззаду</small><h2>${GEARS[k].n}</h2>`, [{ t: 'Вийти з авто', on: () => { this.walk.out(); } }, { t: this.shown ? 'Висадити Олю' : 'Покатати Олю', k: 'main', on: () => this.carry() }], 'ask', 12000); }
  private offer(o: Pal) { const g = this.game, G = GEAR[(o.tw || 0) - 1], T = (w: string) => { this.ride.send({ k: 'ask', id: o.id, w, g: G || '' }); g.d.hud.toast(`Питаємо: ${o.n}…`); }; if (!G) { if (!this.walk.on) { g.ui.card(`<small>Поруч</small><h2>${esc(o.n)}</h2>`, [{ t: 'Вийти з авто', on: () => { this.walk.out(); } }, { t: 'Сісти поруч', k: 'main', on: () => T('seat') }], 'ask', 12000); } else T('seat'); return; } g.ui.card(`<small>Поруч</small><h2>${esc(o.n)}</h2><p>Можна сісти в авто або причепитись ззаду.</p>`, [...(this.walk.on ? [] : [{ t: 'Вийти з авто', on: () => { this.walk.out(); } }]), { t: 'Сісти в авто', on: () => T('seat') }, { t: GEARS[G].n, k: 'main' as const, on: () => T('tow') }], 'ask', 12000); }
  private key(c: string) { if (c === 'KeyU' && !this.game.ui.open) return this.act() || true; if (c === 'Enter' && this.ride.on && !this.game.ui.open) { this.open(); return true; } if (this.game.away === 'ride' || this.game.away === 'tow') { if (c === 'KeyC' || c === 'KeyV') { this.cab = !this.cab; return true; } if (c === 'KeyR' || c === 'KeyL') return true; } return false; }
  /* ---- екран «Друзі» в телефоні ---- */
  get room() { return this.ride.room; } get online() { return !!API; } get count() { return this.ride.count; } get towing() { return !!this.npc; } wave() { this.ride.menu(); } quit() { this.ride.leave(); } join(r: string) { this.ride.join(r === 'new' ? code() : r); }
  /** вийти з авто з телефона */ leave() { if (!this.walk.out()) this.game.d.hud.toast(this.game.busy ? 'Спершу закінчи заїзд' : 'Спочатку зупинись', 'bad'); }
  pal(id: number) { const p = this.ride.pals.get(id); if (!p) return; const m = this.mute.has(p.n); this.game.ui.card(`<small>Кімната ${this.ride.room}</small><h2>${esc(p.n)}</h2>`, [...(p.d === this.ride.me ? [{ t: 'Висадити', on: () => this.kick(id) }] : []), { t: m ? 'Увімкнути чат від гравця' : 'Не показувати чат від гравця', on: () => this.hush(p.n) }, { t: 'Їхати туди', k: 'main' as const, on: () => this.game.goTo(p.foot ? p.fx : p.a.x, p.foot ? p.fz : p.a.z, p.n) }, { t: 'Закрити', on: () => { } }], 'ask'); }
  list() { return [...this.ride.pals.values()].map(p => ({ id: p.id, n: p.n, s: p.d ? (p.d === this.ride.me ? (p.w === 'tow' ? 'на буксирі в тебе' : 'у твоєму авто') : p.w === 'tow' ? 'на буксирі' : 'пасажир') : p.foot ? 'гуляє пішки' : 'за кермом', mine: p.d === this.ride.me, mute: this.mute.has(p.n) })); }
  hush(n: string) { this.mute.has(n) ? this.mute.delete(n) : this.mute.add(n); }
  kick(id: number) { this.ride.send({ k: 'kick', id }); }
  play() { this.ride.send({ k: 'game', on: !this.tag }); if (!this.ride.count) this.game.d.hud.toast('Для квача треба хоча б двох'); }
  /* ---- буксир без мережі: катаємо Олю ---- */
  private dropNpc() { this.npc?.free(); this.npc = null; this.npcGear = ''; }
  private solo() {
    const g = this.game, k = this.gear as Gear, taken = [...this.ride.pals.values()].some(p => p.d === this.ride.me && p.w === 'tow'), want = GEARS[k] && !taken && !g.away && !g.busy ? k + (this.shown ? 1 : 0) : ''; if (want !== this.npcGear) { this.npc?.free(); this.npc = null; this.npcGear = want; if (want) { this.npc = new Sled(g, this.spray, k, 3, this.shown ? NPC[0] : ''); this.npc.place(this.own()); } }
    const slow = g.d.car.phys.speed < 1.2; g.tip('tow', this.npc && !this.shown && slow && !this.ride.count ? `${this.hot}Оля хоче покататись: ${GEARS[k].n.toLowerCase()} вже ззаду` : '', () => this.carry());
  }
  /** Оля сідає чи злазить */ carry() { this.shown = !this.shown; if (this.shown) this.game.ui.speak(NPC[0], 'Поїхали! Тільки не гальмуй різко.', 4); }
  get carrying() { return this.shown && !!this.npc; }
  private step(dt: number) {
    const g = this.game, me = this.ride.me; if (this.f++ % 20 === 0) { this.solo(); this.hints(); } for (const [id, s] of this.sleds) { const d = id === me ? this.host : this.ride.pals.get(id)?.d || 0, o = this.ride.pals.get(d), k = d === me ? this.own() : o ? this.hook(o) : null; if (!k) continue; if (id === me) { const st = g.d.ctl.input.steer; this.lean += (st - this.lean) * Math.min(1, dt * 6); s.lean = this.lean; if ((this.leanT += dt) > .2 && Math.abs(this.lean - this.sent) > .12) { this.leanT = 0; this.sent = this.lean; this.ride.send({ k: 'lean', x: Math.round(this.lean * 100) / 100 }); } } if (s.step(dt, k, id === me)) { this.ride.send({ k: 'fall' }); g.d.audio.whoosh(24); g.d.ctl.buzz(.8, 160); g.d.hud.toast('Злетів! За мить чіпляємось знову', 'bad'); this.paid = 0; } if ((id === me || d === me) && s.run - this.paid > 250) { this.paid = s.run; g.save.pay(25); g.d.hud.toast(`${Math.round(s.run)} м без падіння. +25 ₴`, 'good'); } else if ((id === me || d === me) && s.run < this.paid) this.paid = 0; }
    const n = this.npc; if (n) { if (this.shown) { n.lean = Math.sin(performance.now() / 700) * .25; } if (n.step(dt, this.own(), this.shown)) { g.d.audio.whoosh(20); g.ui.speak(NPC[0], OUCH[Math.random() * OUCH.length | 0], 4); this.paid = 0; } else if (this.shown && n.run - this.paid > 200) { this.paid = n.run; if (performance.now() - this.said > 14000) { this.said = performance.now(); g.ui.speak(NPC[0], SAY[Math.random() * SAY.length | 0], 3); } g.save.pay(10); } else if (n.run < this.paid) this.paid = 0; }
    /* квач: торкнутись іншого авто */ if (this.tag === me && this.ride.on && !g.away && performance.now() - this.tagT > 6000) { const p = g.d.car.phys; for (const o of this.ride.pals.values()) if (!o.d && !o.foot && o.a.show && Math.hypot(o.a.x - p.x, o.a.z - p.z) < 5) { this.tagT = performance.now(); this.ride.send({ k: 'tag', id: o.id }); break; } }
    for (const p of this.ride.pals.values()) if (p.man) { p.man.own.x = p.fx; p.man.own.z = p.fz; p.man.own.h = p.fh; p.man.own.v = Math.max(1.4, Math.hypot(p.fvx, p.fvz) * 1.15); if (Math.hypot(p.man.x - p.fx, p.man.z - p.fz) > 6) { p.man.x = p.fx; p.man.z = p.fz; } }
  } private sent = 0;
  /** клавіша в підказці */ private get hot() { return this.game.d.ctl.touch ? '' : `${prefs.gear ? 'U' : 'F'}: `; }
  private hints() { const g = this.game, o = this.ride.on && !g.away.replace('foot', '') ? this.closest() : null, k = this.hot; g.tip('pal', o && (this.walk.on || g.d.car.phys.speed < 1.2) ? `${k}${esc(o.n)}: сісти поруч${o.tw ? ' або причепитись' : ''}` : '', () => { this.act(); }); g.tip('guest', g.d.ctl.touch && (g.away === 'ride' || g.away === 'tow') ? 'Вийти' : '', () => { this.act(); }); const t = this.tag; g.tip('tag', t && this.ride.on ? t === this.ride.me ? 'Ти квач: торкнись чужого авто' : `Квач: ${esc(this.name(t))}` : ''); for (const p of this.ride.pals.values()) p.el.classList.toggle('it', t === p.id); }
  private render(_dt: number, _p: boolean) { for (const [id, s] of this.sleds) { const d = id === this.ride.me ? this.host : this.ride.pals.get(id)?.d || 0, o = this.ride.pals.get(d), k = d === this.ride.me ? this.drawn() : o ? this.hook(o) : null; if (k) s.draw(k); } this.npc?.draw(this.drawn()); }
  private drawn(): Hook { const k = this.own(), g = this.game.d.car.group; k.x = g.position.x; k.z = g.position.z; k.h = g.rotation.y; return k; }
}
