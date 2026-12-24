// Покатушки: інші гравці на вулицях, до 16 у кімнаті, крізь них можна проїхати. Свою машину шлемо 12 разів на секунду, чужі показуємо із затримкою 170 мс, щоб рух був плавним. Без VITE_API_URL вимкнено.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Actor, Kind } from '../game/Fleet';
import { esc } from '../ui/GameHud';
import { API, type Cloud } from './Cloud';

const EM = ['Привіт!', 'Файно!', 'Їдь за мною', 'Йой…', 'Ще раз!', 'На каву?'], LAG = .17; interface Snap { t: number; v: number[] }
interface Pal { id: number; n: string; a: Actor; q: Snap[]; m: { x: number; z: number; k: 'pal'; on: boolean; n: string }; el: HTMLElement; say: number; off: number; last: number }
export class Ride {
  private ws: WebSocket | null = null; room = ''; private open = true; private pals = new Map<number, Pal>(); private t = 0; private el = document.createElement('div'); private tags = document.createElement('div'); private try = 0; private want: string | null = null; private look = '';
  constructor(private game: Game, private cloud: Cloud, private cam: THREE.PerspectiveCamera, private paint: () => number) {
    if (!API) return; this.tags.id = 'tags'; document.body.append(this.tags); this.el.className = 'seg'; const r = document.createElement('div'); r.className = 'row'; r.innerHTML = '<label>Покатушки</label>'; r.append(this.el); document.querySelector('#party')?.closest('.row')?.after(r); this.draw();
    const q = game.d.quiet; game.d.quiet = v => q(v || this.on); game.mods.push({ step: dt => this.step(dt), render: (_dt, p) => this.label(p), key: c => { if (c === 'Horn' && this.on) this.emote(0); } }); /* на паузі гра не їде, але місце в кімнаті лишається */ setInterval(() => { if (this.on) this.send({ k: 'hb' }); }, 6000);
  }
  get on() { return !!this.room; } get count() { return this.pals.size; }
  private draw() {
    const E = this.el, add = (t: string, f: () => void) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; E.append(b); }; E.innerHTML = ''; if (this.on) { add(`Кімната ${this.room} · ${this.count + 1}`, () => this.menu()); add('Вийти', () => this.leave()); return; }
    add('Їхати з усіма', () => this.join('')); add('Своя кімната', () => this.join(Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ'[Math.random() * 23 | 0]).join(''))); const i = document.createElement('input'); i.placeholder = 'Код друга'; i.maxLength = 6; i.setAttribute('aria-label', 'Код кімнати'); i.spellcheck = false; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && i.value.trim().length > 3) this.join(i.value.trim().toUpperCase()); }; E.append(i);
  }
  /** жести: у компанії слів мало */ menu() { this.game.ui.card(`<small>Кімната ${this.room}</small><h2>Разом ${this.count + 1}</h2><p>${[...this.pals.values()].map(p => esc(p.n)).join(', ') || 'Поки сам. Скажи друзям код кімнати.'}</p>`, [...EM.map((t, i) => ({ t, on: () => this.emote(i) })), { t: 'Закрити', on: () => { } }], 'ask'); }
  emote(e: number) { this.send({ k: 'em', e }); }
  private send(o: object) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  private car(): [string, number] { const id = String(this.game.garage.val('car') || ''), s = this.game.d.car.model.shell; return [id, s ? s.paint.color.getHex() : this.paint()]; }
  join(room: string) {
    this.leave(false); this.want = room; const w = this.ws = new WebSocket(API.replace(/^http/, 'ws') + '/api/ride'), H = this.game.d.hud, [car, col] = this.car(); let hi = false; H.toast('Шукаємо компанію…'); w.onopen = () => { this.look = car + col; w.send(JSON.stringify({ k: 'in', token: this.cloud.acc?.token, room, car, col })); };
    w.onmessage = e => { if (this.ws !== w) return; let m: any; try { m = JSON.parse(e.data); } catch { return; } if (m.k === 'hi') { hi = true; this.try = 0; this.room = m.room; this.want = m.open ? '' : m.room; this.open = m.open; for (const p of m.l) this.add(p); this.game.d.quiet(false); H.toast(m.l.length ? `Кімната ${m.room}: нас ${m.l.length + 1}` : `Кімната ${m.room}. Поки сам`, 'big'); this.draw(); } else if (m.k === 'new') { const old = this.pals.has(m.p.id); this.add(m.p); if (!old) H.toast(`${m.p.n} приєднується`, 'good'); this.draw(); } else if (m.k === 'bye') { const p = this.pals.get(m.id); if (p) { H.toast(`${p.n} їде додому`); this.drop(p); this.draw(); } } else if (m.k === 'full') { this.want = null; H.toast('У кімнаті вже шістнадцять', 'bad'); } else if (m.k === 'em') { const p = this.pals.get(m.id); if (p && EM[m.e]) { p.el.dataset.s = EM[m.e]; p.say = 3; this.game.d.audio.click(.8); } } else if (m.k === 'p') for (const [id, ...v] of m.l) { const p = this.pals.get(id); if (!p) continue; if (v[8] === p.last) continue; const now = performance.now() / 1000, o = now - v[8]; /* пакети приходять нерівно, тож час беремо в того, хто їде: найшвидша доставка — еталон, який поволі відпускаємо */ p.off = Math.abs(o - p.off) > 2 ? o : Math.min(o, p.off + .0004); p.last = v[8]; p.q.push({ t: v[8] + p.off, v }); if (p.q.length > 24) p.q.shift(); } };
    w.onclose = () => { if (this.ws !== w) return; this.clear(); this.draw(); if (this.want !== null && this.try++ < 4) { const r = this.want; setTimeout(() => { if (this.want === r && !this.on) this.join(r); }, 1200 * this.try); } else { this.want = null; H.toast(hi ? 'Зв\'язок із кімнатою втрачено' : 'Нема зв\'язку із сервером', 'bad'); } };
  }
  leave(say = true) { this.want = null; const w = this.ws; this.ws = null; w?.close(); const was = this.on; this.clear(); this.draw(); if (was && say) this.game.d.hud.toast('Далі їдеш сам'); }
  private clear() { this.room = ''; this.game.score.pair = 0; for (const p of [...this.pals.values()]) this.drop(p); this.game.d.quiet(false); }
  private add(c: { id: number; n: string; car: string; col: number }) {
    const g = this.game, o = this.pals.get(c.id), t: Kind = c.car === 'marsh' ? 'marsh' : c.car === 'zhyg' || c.car === 'kop' ? 'lada' : c.car === 'dev' ? 'sam' : 'sport'; if (o) { o.a.t = t; o.a.col = c.col; return; }
    const el = document.createElement('span'); el.textContent = c.n; this.tags.append(el); const a = g.fleet.add(t, c.col, 0, 0, 0, { show: false, solid: 0 }), p: Pal = { id: c.id, n: c.n, a, q: [], el, say: 0, off: 1e9, last: -1, m: { x: 0, z: 0, k: 'pal', on: false, n: c.n } }; g.marks.push(p.m); g.sync(); this.pals.set(c.id, p);
  }
  private drop(p: Pal) { const g = this.game; g.fleet.remove(p.a); const i = g.marks.indexOf(p.m); if (i >= 0) g.marks.splice(i, 1); p.el.remove(); this.pals.delete(p.id); g.sync(); }
  private step(dt: number) {
    if (!this.on) return; const p = this.game.d.car.phys, c = this.game.d.car; if ((this.t += dt) > 1 / 12) { this.t = 0; const r = (v: number, k = 100) => Math.round(v * k) / k; this.send({ k: 'p', v: [r(p.x), r(p.z), r(p.heading, 1000), r(p.vx), r(p.vz), r(p.drifting ? Math.min(1, Math.abs(p.rearSlide) / 9) : 0), r(c.brake), r(c.y + c.air), r(performance.now() / 1000 % 9e4, 1000)] }); const [car, col] = this.car(); if (this.look !== car + col) { this.look = car + col; this.send({ k: 'car', car, col }); } }
    const T = performance.now() / 1000 - LAG; let near = 0; for (const o of this.pals.values()) {
      const q = o.q, a = o.a; if (!q.length) continue; while (q.length > 2 && q[1].t < T) q.shift(); const e = q[0], n = q[1]; let x = e.v[0], z = e.v[1], h = e.v[2], y = e.v[7], s = e; if (n && n.t > e.t) { const k = Math.max(0, Math.min(1, (T - e.t) / (n.t - e.t))); if (Math.hypot(n.v[0] - x, n.v[1] - z) < 25) { x += (n.v[0] - x) * k; z += (n.v[1] - z) * k; h += Math.atan2(Math.sin(n.v[2] - h), Math.cos(n.v[2] - h)) * k; y += (n.v[7] - y) * k; } s = k > .5 ? n : e; } else { /* пакет затримався: чверть секунди їдемо за швидкістю */ const k = Math.max(0, Math.min(.25, T - e.t)); x += e.v[3] * k; z += e.v[4] * k; }
      const far = Math.hypot(x - a.x, z - a.z) > 20; if (far || !a.show) { a.x = a.px = x; a.z = a.pz = z; a.h = a.ph = h; } else { a.x = x; a.z = z; a.h = h; } a.y = y; a.vx = s.v[3]; a.vz = s.v[4]; a.slide = s.v[5]; a.brake = s.v[6]; a.show = true; o.m.x = x; o.m.z = z; o.m.on = true; o.say -= dt; if (a.slide > .22 && Math.hypot(a.vx, a.vz) > 6) { const d = Math.hypot(x - p.x, z - p.z); if (d < 14) near += Math.min(1, 1 - (d - 5) / 9.5); }
    } this.game.score.pair = near;
  }
  private v = new THREE.Vector3();
  private label(on: boolean) { if (!this.pals.size) return; const L = [...this.pals.values()].map(p => ({ p, d: Math.hypot(p.a.x - this.cam.position.x, p.a.z - this.cam.position.z) })).sort((a, b) => a.d - b.d); L.forEach(({ p, d }, i) => { const s = p.el.style; if (!on || i > 7 || d > 120 || !p.a.show) { s.display = 'none'; return; } const v = this.v.set(p.a.x, p.a.y + 1.95, p.a.z).project(this.cam); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) { s.display = 'none'; return; } s.display = ''; s.transform = `translate(${((v.x * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - v.y * .5) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; s.opacity = String(Math.min(1, (120 - d) / 40)); p.el.classList.toggle('say', p.say > 0); }); }
}
