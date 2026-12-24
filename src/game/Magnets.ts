// Магніти районів: у кожному куточку міста є причина туди приїхати. Поруч із гравцем живе лише один, решта нічого не рахують і не малюють.
// Самі забави — у mags.ts; тут вибір найближчого, перше знайомство, список у вкладці «Місто» і подарунок за фото ялинки.
import * as THREE from 'three';
import type { Game } from './Game';
import type { Photo } from '../film/Photo';
import type { People, Man } from '../map/People';
import type { Spray } from '../atmosphere/TireTrails';
import type { Explore } from './Explore';
import type { Mark } from '../ui/Quests';
import { esc } from '../ui/GameHud';
import { MAGS } from './mags';

export interface Ext { photo: Photo; cam: THREE.PerspectiveCamera; tree: { x: number; z: number }; /** ялинка зараз стоїть */ fest: () => boolean; people: People; spray: Spray; explore: Explore; low: () => boolean; /** рух на вулиці: true — нових авто немає */ quiet: (v: boolean) => void }
export interface Mag { id: string; n: string; /** що зробити: рядок у меню */ d: string; x: number; z: number; /** ближче цього оживає, м */ r: number; /** ближче цього знайомимось */ near?: number; /** хто говорить і що */ hi?: [string, string]; done: () => boolean; on?: () => void; off?: () => void; /** авто переставили */ reset?: () => void; step?: (dt: number, D: number) => void; render?: (dt: number, D: number) => void; key?: (c: string) => boolean }
export class Magnets {
  private v = new THREE.Vector3(); private f = 0; cur: Mag | null = null; all: Mag[]; root = new THREE.Group(); private mark: Mark = { x: 0, z: 0, k: 'event', on: false }; private el = document.querySelector<HTMLElement>('#mags');
  constructor(public game: Game, public e: Ext) {
    e.photo.onShot = () => this.shot(); game.d.scene.add(this.root); game.marks.push(this.mark); this.all = MAGS.map(f => f(this));
    game.mods.push({ step: dt => { if (this.f++ % 12 === 0) this.pick(); const m = this.cur; if (m?.step) m.step(dt, this.dist(m)); }, render: dt => { const m = this.cur; if (m?.render) m.render(dt, this.dist(m)); }, reset: () => { this.cur?.reset?.(); this.tip(''); this.pick(); }, key: c => !!this.cur?.key?.(c) });
  }
  dist(m: Mag) { const p = this.game.d.car.phys; return Math.hypot(m.x - p.x, m.z - p.z); }
  private pick() {
    let b: Mag | null = null, d = 1e9; for (const m of this.all) { const D = this.dist(m) / m.r; if (D < (m === this.cur ? 1.12 : 1) && D < d) { d = D; b = m; } } if (b !== this.cur) { this.cur?.off?.(); this.tip(''); this.cur = b; b?.on?.(); }
    if (b && this.game.drove > 30 && !this.game.busy && this.dist(b) < (b.near ?? 45) && !this.game.save.flag('mg_' + b.id)) { this.game.save.flag('mg_' + b.id, 1); if (b.hi) this.say(b.hi[0], b.hi[1], 7); this.game.d.audio.chime(1); }
  }
  say(w: string, t: string, s = 5) { this.game.ui.speak(w, t, s); }
  tip(t: string, f?: () => void) { this.game.tip('mag', t, f); }
  pay(v: number, why: string) { this.game.save.pay(v); this.game.d.hud.toast(`${why} +${v} ₴`, 'rec'); this.game.d.audio.chime(6); }
  /** клавіша або дотик */ press(k: string) { return this.game.d.ctl.touch ? 'торкнись' : k; }
  person(x: number, z: number, h: number, coat?: number) { const m = this.e.people.actor(x, z, h, Math.random(), coat); m.own.h = h; return m; }
  drop(m: Man | null) { if (m) this.e.people.drop(m); }
  get touch() { return this.game.d.ctl.touch; }
  /** забави, які живуть в інших частинах гри: тут лише для списку */
  private far = (): { n: string; d: string; x: number; z: number; done: () => boolean }[] => { const P = (id: string) => () => !!this.game.pins?.has(id); return [{ n: 'Паровозик у парку', d: 'прокатай дітей', x: -1177, z: 1300, done: P('kids') }, { n: 'Головна ялинка', d: 'сфотографуй її (O)', x: this.e.tree.x, z: this.e.tree.z + 40, done: () => this.game.save.has('cabgar:1') }, { n: 'Лід Міського озера', d: 'намалюй щось слідами (I)', x: -1605, z: 880, done: P('ice') }, { n: 'Трампліни на озері', d: 'пострибай на трьох рампах', x: -1036, z: 601, done: P('fly') }, { n: 'Велика рампа', d: 'постав прапорець на Німецькому озері', x: -1840, z: -1030, done: () => !!this.game.save.flag('fly_big') }, { n: 'Майданчик за «Рухом»', d: 'збудуй свою трасу з конусів', x: -1003, z: 1770, done: () => !!this.game.save.flag('m_lot') }, { n: 'Нічний клуб', d: 'увечері: розвези друзів, поки грає пісня', x: 2327, z: -283, done: () => !!this.game.save.flag('disco') }, { n: 'Ресторан на Стометрівці', d: 'увечері: довези роли рівно', x: -154, z: 189, done: () => this.game.save.has('stk:rol') }, { n: 'Коктейль-бар', d: 'увечері: коктейль дня дає колір неону', x: -35, z: 122, done: () => Array.from({ length: 7 }, (_, i) => this.game.save.flag('ck' + i)).some(Boolean) }, { n: 'Переїзд на вокзалі', d: 'випередь потяг', x: 890, z: -240, done: P('rail') }]; };
  /** список у меню: що є в районах і що вже зроблено; дотик ставить мітку */
  draw() {
    const el = this.el; if (!el) return; const all = [...this.all, ...this.far()], n = all.filter(m => m.done()).length; el.innerHTML = `<p class="note">Магніти районів: ${n} з ${all.length}</p>`; const g = document.createElement('div'); g.className = 'seg'; for (const m of all) { const b = document.createElement('button'); b.className = 'item' + (m.done() ? ' got' : ''); b.innerHTML = `${esc(m.n)}<small>${esc(m.done() ? 'є' : m.d)}</small>`; b.onclick = () => { this.game.goTo(m.x, m.z, m.n); this.onGo(); }; g.append(b); } el.append(g);
  }
  onGo: () => void = () => { };
  /** точка в кадрі камери, з запасом від краю */
  seen(x: number, y: number, z: number) { const c = this.e.cam; this.v.set(x, y, z).applyMatrix4(c.matrixWorldInverse); if (this.v.z > -.5) return false; this.v.applyMatrix4(c.projectionMatrix); return Math.abs(this.v.x) < .96 && Math.abs(this.v.y) < .96; }
  /** фото: головна ялинка в кадрі дарує гірлянду в салон */
  private shot() {
    const g = this.game, { cam, tree, fest } = this.e; if (fest() && Math.hypot(cam.position.x - tree.x, cam.position.z - tree.z) < 130 && [4, 9, 15].some(y => this.seen(tree.x, y, tree.z)) && g.garage.give('cabgar', 1)) { g.d.hud.toast('Гірлянда в салон — подарунок від ялинки', 'big'); g.d.audio.chime(8); }
  }
}
