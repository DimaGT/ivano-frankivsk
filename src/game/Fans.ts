// Люди, яким подобається: глядачі гукають і свистять на занос, перехожі знімають машину на телефон, а карспотер ще й надсилає кадр. Нові люди не створюються: діє той, хто вже йде поруч.
import * as THREE from 'three';
import type { Game } from './Game';
import type { People, Man } from '../map/People';
import type { Shout } from '../audio/Cheer';
import { H } from '../map/terrain';
import { U } from '../scene/shared';
import type { YELL } from './yells';
import { esc } from '../ui/GameHud';
import { sees } from './Driver';
import { drawLogo, logo } from '../ui/brand';
import { give, stamp } from '../film/frame';

/** кадр світу з точки: x, висота, z → куди дивиться */
export type Snap = (x: number, y: number, z: number, tx: number, ty: number, tz: number, fov: number, mono: boolean) => Promise<HTMLCanvasElement | null>;
logo('ember-dark');
const SAY = ['Оце машина. Дідо би оцінив.', 'Стояв за хлібом, а тут таке.', 'Мамо, я ледь не впав, але кадр є!', 'Звук прийшов раніше за машину.', 'Франківськ не спить і нам не дає.', 'Номер не замазую, він сам усе каже.', 'Пів години мерз. Було варто.', 'Кіт на балконі теж дивився.', 'Боком і без фільтрів.', 'Скину в чат будинку, най заздрять.', 'Це вже третій круг, я рахую.', 'Заднє колесо бачило більше за мене.'];
const pick = <T>(l: T[]) => l[Math.random() * l.length | 0];

/** знімок на екрані: полароїд карспотера або чорно-біле фото камери; торкнись — збережеться */
export class Print {
  private el = document.createElement('div'); private t = 0;
  constructor(private game: Game) { this.el.id = 'print'; document.querySelector('#hud')!.append(this.el); }
  show(c: HTMLCanvasElement, text: string, sub: string, cls: string, file: string, ms = 6500) {
    const W = c.width, F = Math.round(W * (cls === 'radar' ? .075 : .15)), out = document.createElement('canvas'), g = out.getContext('2d')!, b = cls === 'radar' ? 0 : Math.round(W * .035), font = '"Avenir Next","Segoe UI",Roboto,sans-serif'; out.width = W + b * 2; out.height = c.height + b + F; g.fillStyle = cls === 'radar' ? '#0a0b0d' : '#f6f2e9'; g.fillRect(0, 0, out.width, out.height); g.drawImage(c, b, b);
    if (cls === 'radar') { g.fillStyle = '#fff'; g.font = `700 ${F * .52}px ui-monospace,Menlo,monospace`; g.textBaseline = 'middle'; g.fillText(text, F * .3, c.height + F / 2); g.textAlign = 'right'; g.fillText(sub, W - F * .3, c.height + F / 2); } else { g.fillStyle = '#23262d'; g.textBaseline = 'middle'; let f = F * .30; g.font = `italic 600 ${f}px ${font}`; const w = g.measureText(text).width; if (w > W * .98) g.font = `italic 600 ${f *= W * .98 / w}px ${font}`; g.fillText(text, b, c.height + b + F * .30); g.fillStyle = '#8a857a'; g.font = `500 ${F * .2}px ${font}`; g.fillText(sub, b, c.height + b + F * .70); drawLogo(g, 'ember-dark', W + b, c.height + b + F * .55, F * .27, 'right'); }
    out.onclick = () => out.toBlob(q => { if (q) void give(q, `caliber-airlines-${file}-${stamp()}.jpg`, text).then(r => { if (r === 'saved') this.game.d.hud.toast('Знімок збережено', 'rec'); }); }, 'image/jpeg', .92);
    this.el.className = cls; this.el.replaceChildren(out); out.setAttribute('aria-label', esc(text)); void this.el.offsetWidth; this.el.classList.add('on'); clearTimeout(this.t); this.t = window.setTimeout(() => this.el.classList.remove('on'), ms);
  }
}
/** спалахи: телефон, фотоапарат, камера на стовпі */
export class Flashes {
  private l: { s: THREE.Sprite; t: number; k: number }[] = [];
  constructor(scene: THREE.Scene) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.12, 'rgba(235,242,255,.95)'); r.addColorStop(.4, 'rgba(190,212,255,.25)'); r.addColorStop(1, 'rgba(160,190,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })); s.visible = false; s.layers.set(1); s.renderOrder = 8; scene.add(s); this.l.push({ s, t: 0, k: 1 }); } }
  fire(x: number, y: number, z: number, k: number) { const e = this.l.find(q => q.t <= 0) || this.l[0]; e.t = .15; e.k = k; e.s.position.set(x, y + H(x, z) - U.uTerB.value, z); e.s.userData.y = y + H(x, z); /* рельєф рахується від землі під авто */ e.s.visible = true; }
  render(dt: number) { for (const e of this.l) if (e.t > 0) { e.t -= dt; e.s.position.y = e.s.userData.y - U.uTerB.value; const a = Math.max(0, e.t / .15); e.s.visible = e.t > 0; e.s.scale.setScalar(e.k * (1.2 + 1.6 * a)); (e.s.material as THREE.SpriteMaterial).color.setScalar(a * a * 5); } }
}
export class Fans {
  private next = 1; private wait = 22; private n = 0; private cur: { m: Man; t: number; shots: number; big: boolean } | null = null; private last = -200; private T = 0; private was = 0; private slide = 0; private fl = 1; private hitT = 0; private word = 3;
  constructor(private game: Game, private people: People, private snap: Snap, private print: Print, private flashes: Flashes, private low: () => boolean) { game.mods.push({ step: dt => this.step(dt), reset: () => { this.cur = null; } }); }
  /** гукнути з боку людини */
  private shout(m: Man, k: Shout, v: number, say?: keyof typeof YELL) { const g = this.game, c = g.d.follow.cam, dx = m.x - c.position.x, dz = m.z - c.position.z, D = Math.hypot(dx, dz) || 1, e = c.matrixWorld.elements, pan = (dx * e[0] + dz * e[2]) / D * .8; /* словами — не частіше, ніж раз на кілька секунд, решту часу просто гукають */ if (say && this.T > this.word && g.ui.yell(say, v, D, pan)) { this.word = this.T + 5 + Math.random() * 7; return; } g.d.audio.cheer(k, v / (1 + D / 9), pan); }
  /** світло згасло чи вернулось: гукає хтось поруч, решта підхоплює */
  cry(k: 'dark' | 'light') { const l = this.people.around; if (!l.length) return; this.word = 0; this.shout(pick(l), k === 'dark' ? 'oi' : 'oh', .9, k); if (l.length > 2) setTimeout(() => this.shout(pick(l), k === 'dark' ? 'oh' : 'clap', .7), 900); }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys, W = this.people.watchers; this.T += dt; this.hitT -= dt; const show = p.drifting && Math.abs(p.slip) > .2 && p.speed > 6; if (show) this.slide += dt;
    this.next = Math.max(-.2, this.next - dt * Math.min(2.2, .8 + W.length * .16)); if (W.length && g.d.audio.ctx) {
      if (show && this.next < 0) { const m = W[Math.random() * Math.min(6, W.length) | 0], hot = Math.min(1, Math.abs(p.slip) / .8 * .5 + p.speed / 30 * .5), r = Math.random(); this.shout(m, hot > .55 ? r < .28 ? 'oh' : r < .5 ? 'wow' : r < .68 ? 'ogo' : r < .88 ? 'whistle' : 'hey' : r < .3 ? 'wow' : r < .55 ? 'hey' : r < .8 ? 'whistle' : 'ogo', .5 + .4 * hot, hot > .5 ? 'hot' : 'go'); this.next = 1.5 + Math.random() * 2.8; }
      if (p.impact > 4 && this.hitT < 0) { this.hitT = 4; this.shout(pick(W), 'oi', .8, 'hit'); this.slide = 0; }
      this.fl -= dt * Math.min(3, W.length * .4); if (show && this.fl < 0) { this.fl = 1.4 + Math.random() * 3; this.flash(pick(W)); }
    }
    if (show) this.was = 1.1; else if (this.was > 0 && (this.was -= dt) <= 0) { if (this.slide > 3.2 && W.length > 1) { this.shout(W[0], 'clap', .8); if (this.slide > 6) setTimeout(() => W[1] && this.shout(W[1], 'oh', .7, 'bravo'), 250); } this.slide = 0; }
    // --- карспотери ---
    const C = this.cur; if (C) { C.t -= dt; const D = Math.hypot(C.m.x - p.x, C.m.z - p.z); if (C.m.dead || D > 46 || C.m.run > 0) { C.m.film = 0; this.cur = null; return; } if (C.t < 0) { if (C.shots-- > 0) { C.t = .5 + Math.random() * 1.1; this.flash(C.m); if (D < 24) g.d.audio.click(.8 / (1 + D / 7)); if (C.big && D > 4 && D < 30 && sees(g.d.city, C.m.x, C.m.z, p.x, p.z)) { C.big = false; void this.photo(C.m); } } else this.cur = null; } return; }
    if ((this.wait -= dt) > 0 || p.speed > 26 || g.ui.open) return; this.wait = 1.2; const s = Math.sin(p.heading), c = Math.cos(p.heading), l = this.people.around.filter(m => { const dx = m.x - p.x, dz = m.z - p.z, D = Math.hypot(dx, dz); return !m.own && m.run <= 0 && m.sc > .8 && D > 7 && D < 30 && (dx * s + dz * c) / D > .1 && m.seed * 5 % 1 < .6; }); if (!l.length) return;
    const m = pick(l), big = !this.low() && !g.busy && this.n % 3 === 1 && this.T - this.last > 100; this.n++; m.film = 5 + Math.random() * 3; this.cur = { m, t: 1.3, shots: 1 + (Math.random() * 3 | 0), big }; this.wait = 38 + Math.random() * 60;
  }
  /** телефон у піднятій руці */
  private flash(m: Man) { this.flashes.fire(m.x + Math.sin(m.h) * .45 - Math.cos(m.h) * .22, 1.72 * m.sc, m.z + Math.cos(m.h) * .45 + Math.sin(m.h) * .22, U1()); }
  private async photo(m: Man) { const g = this.game, p = g.d.car.phys; this.last = this.T; const D = Math.hypot(p.x - m.x, p.z - m.z) || 1, o = Math.min(1.3, D * .3) / D; /* об'єктив трохи попереду витягнутої руки, інакше вона й рукав закривають пів кадру */ const c = await this.snap(m.x + (p.x - m.x) * o, 1.62, m.z + (p.z - m.z) * o, p.x, .72, p.z, Math.max(16, Math.min(46, 330 / Math.hypot(m.x - p.x, m.z - p.z))), false); if (!c) return; const f = g.save.flag('spot', g.save.flag('spot') + 1); this.print.show(c, '«' + pick(SAY) + '»', `Карспотер, кадр № ${f}`, 'spot', 'spotter'); }
}
const U1 = () => .8 + Math.random() * .5;
