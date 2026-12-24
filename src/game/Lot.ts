// Майданчик за стадіоном: конуси, шини й рампу ставиш сам, проїжджаєш коло — і воно стає заїздом. Трасу видно лише тобі, доки не надішлеш посилання.
import * as THREE from 'three';
import type { Game } from './Game';
import type { Ramps } from './Ramps';
import type { Race } from './Races';
import { Loose } from './loose';
import { Stuff, stuffMat } from './stuff';
import { ramp } from '../car/Air';
import { patch } from '../scene/shared';
import { b64, unb64 } from './Save';
import { share } from './Share';

export const LOT = { x: -1003, z: 1770, r: 36 }; const MAX = 60, PACK = { mu: .62, drag: .02, kind: 2 };
/** c — конуси й шини [x, z, вид], r — рампа [x, z, напрям], p — коло; усе в дециметрах від середини майданчика, кут у сотих */
interface Data { c: number[][]; r: number[] | null; p: number[] }
const none = (): Data => ({ c: [], r: null, p: [] }), nums = (a: any, n: number) => Array.isArray(a) && a.length <= n && a.every(v => Number.isFinite(v) && Math.abs(v) < 700);
/** чуже посилання або пошкоджений запис: лише те, що має правильний вигляд */
function clean(o: any): Data | null { if (!o || !Array.isArray(o.c) || o.c.length > MAX || !o.c.every((q: any) => nums(q, 3) && q.length === 3) || !(o.r === null || nums(o.r, 3) && o.r.length === 3) || !nums(o.p, 400) || o.p.length % 2) return null; return { c: o.c.map((q: number[]) => [...q]), r: o.r ? [...o.r] : null, p: [...o.p] }; }
const enc = (d: Data) => b64(new TextEncoder().encode(JSON.stringify([d.c, d.r, d.p]))), dec = (s: string) => { try { const [c, r, p] = JSON.parse(new TextDecoder().decode(unb64(s))); return clean({ c, r, p }); } catch { return null; } };

export class Lot {
  private cones: Loose | null = null; private tyres: Loose | null = null; private pad: THREE.Mesh | null = null; d: Data = none(); private el = document.createElement('div'); private rec: { p: number[]; h: number; len: number; a: number } | null = null; private f = 0; private on = false; private shown = ''; private still = 0; private said = false; race: Race | null = null; private guest = false; private dirty = false;
  constructor(private game: Game, private ramps: Ramps) {
    this.el.id = 'lot'; document.querySelector('#hud')!.append(this.el); this.d = dec(game.save.d.lot || '') || none(); this.make(); game.mods.push({ step: dt => this.step(dt), render: () => { this.cones?.draw(); this.tyres?.draw(); }, reset: () => { this.rec = null; this.f = 0; this.draw(); }, key: c => this.key(c) });
    game.onRace.push(r => { if (r.id === 'own') this.put(); this.draw(); }); game.onQuit.push(() => this.draw()); game.onFinish.push(o => { if (o.race.id === 'own') { game.save.flag('m_lot', 1); this.still = 0; } this.draw(); });
  }
  private inside(m = 0) { const p = this.game.d.car.phys; return Math.hypot(p.x - LOT.x, p.z - LOT.z) < LOT.r + m; }
  private build() {
    if (this.cones) return; const g = this.game, S = g.d.scene, C = g.d.city, k = new Stuff().cone(.2, .7, 0, .05, 0, 0xf05a14, 0, 9).cyl(.145, .1, 0, .3, 0, 0xf4f6fa, 0, 9, .115).box(.44, .05, .44, 0, 0, 0, 0xd84e10), t = new Stuff(); for (let i = 0; i < 2; i++) t.put(new THREE.TorusGeometry(.25, .1, 7, 14).rotateX(Math.PI / 2).translate(0, .1 + i * .2, 0), i ? 0xe8ebf0 : 0x1c1d20);
    this.cones = new Loose(C, k.done(), MAX, .24, .3, S); this.tyres = new Loose(C, t.done(), MAX, .36, .4, S); for (const l of [this.cones, this.tyres]) l.onHit = () => { const r = g.races.run; if (r?.race.id === 'own') { g.score.cur = Math.max(0, g.score.cur - 150); g.d.hud.toast('Збито −150', 'bad'); } g.d.audio.clang(2); };
    const m = patch(new THREE.MeshStandardMaterial({ color: 0xcfdcee, roughness: .28, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { key: 'lot', color: `{ vec2 c=vWP.xz-vec2(${LOT.x.toFixed(1)},${LOT.z.toFixed(1)}); float r=length(c),n=vn(vWP.xz*.35),s=vn(vWP.xz*vec2(3.1,2.7)); diffuseColor.rgb=mix(vec3(.50,.60,.74),vec3(.72,.79,.90),smoothstep(.25,.8,n)*.8+s*.2)*mix(vec3(.62,.60,.58),vec3(1.),uSn); diffuseColor.a=smoothstep(${LOT.r.toFixed(1)},${(LOT.r - 5).toFixed(1)},r)*.94; }`, rough: 'roughnessFactor=mix(.16,.55,vn(vWP.xz*.35));' });
    this.pad = new THREE.Mesh(new THREE.CircleGeometry(LOT.r, 72).rotateX(-Math.PI / 2), m); this.pad.position.set(LOT.x, .12, LOT.z); this.pad.receiveShadow = true; this.pad.layers.set(1); this.pad.renderOrder = 2; S.add(this.pad); void stuffMat;
  }
  /** розставити все на місця */
  private put(pop = false) { const f = (k: number) => this.d.c.filter(q => q[2] === k).map(q => [LOT.x + q[0] / 10, LOT.z + q[1] / 10, q[0]] as [number, number, number]); this.cones?.set(f(0), pop); this.tyres?.set(f(1), pop); const r = this.d.r; this.ramps.mine(r ? ramp(LOT.x + r[0] / 10, LOT.z + r[1] / 10, r[2] / 100, 6, 5, .75) : null); }
  private keep() { this.dirty = false; if (this.guest) return; this.game.save.d.lot = enc(this.d); this.game.save.touch(); }
  private make() { const p = this.d.p; this.race = p.length < 16 ? null : this.game.races.make({ id: 'own', n: 'Моя траса', kind: 'ring', laps: 2, raw: true, via: p.map((v, i) => (i % 2 ? LOT.z : LOT.x) + v / 10) }, null); }
  private near() {
    const g = this.game, C = g.d.city, p = g.d.car.phys, on = Math.hypot(p.x - LOT.x, p.z - LOT.z) < 230; if (on !== this.on) { this.on = on; if (on) { this.build(); this.put(); } else { this.cones?.clear(); this.tyres?.clear(); this.ramps.mine(null); if (this.guest) { this.guest = false; this.d = dec(g.save.d.lot || '') || none(); this.make(); } } if (this.pad) this.pad.visible = on; }
    if (!g.school.on) { if (on && !C.pad) C.pad = { x: LOT.x, z: LOT.z, r: LOT.r - 1, s: PACK }; else if (!on && C.pad?.s === PACK) C.pad = null; } if (on && this.inside() && !this.said && !g.busy && g.drove > 15) { this.said = true; g.ui.speak('Оля', 'Порожній майданчик, повний багажник конусів. Став, як душа просить.', 5); } this.draw();
  }
  private step(dt: number) {
    if (this.f++ % 15 === 0) this.near(); if (!this.on) return; this.cones?.step(dt); this.tyres?.step(dt); const g = this.game, p = g.d.car.phys, r = this.rec;
    if (r) {
      const n = r.p.length, X = p.x - LOT.x, Z = p.z - LOT.z, d = Math.hypot(X - r.p[n - 2], Z - r.p[n - 1]); if (d > 3.5) { r.p.push(X, Z); r.len += d; this.draw(); if (r.len > 600) { this.stop('Коло задовге: зробімо коротше'); return; } } if (!this.inside(14)) { this.stop('Коло має лишатись на майданчику'); return; }
      const sh = Math.sin(r.h), ch = Math.cos(r.h), a = (X - r.p[0]) * sh + (Z - r.p[1]) * ch, lat = (X - r.p[0]) * ch - (Z - r.p[1]) * sh, over = r.a < 0 && a >= 0 && a < 4 && Math.abs(lat) < 9; r.a = a; /* перетнув лінію старту в той самий бік */
      if (r.len > 45 && over && p.vx * sh + p.vz * ch > 0) { this.d.p = r.p.map(v => Math.round(v * 10)); this.rec = null; for (const k of ['own', 'own~']) delete g.save.d.races[k]; this.make(); this.keep(); g.d.audio.chime(6); g.d.hud.toast(`Траса готова: ${Math.round(r.len)} м`, 'big'); this.draw(); }
    } else if (!g.busy && this.down && p.speed < 1) { this.still += dt; if (this.still > 1.2) { this.still = 0; this.put(true); } } else this.still = 0;
  }
  private get down() { return (this.cones?.down || 0) + (this.tyres?.down || 0); }
  private stop(t = '') { this.rec = null; if (t) this.game.d.hud.toast(t, 'bad'); this.draw(); }
  // ---- кнопки ----
  private behind(d: number) { const p = this.game.d.car.phys; return [Math.round((p.x - Math.sin(p.heading) * d - LOT.x) * 10), Math.round((p.z - Math.cos(p.heading) * d - LOT.z) * 10)]; }
  private add(k: number) { if (this.d.c.length >= MAX) { this.game.d.hud.toast('Більше не влізе: 60 штук', 'bad'); return; } const [x, z] = this.behind(3.1); if (Math.hypot(x, z) > LOT.r * 10 || this.d.c.some(q => Math.hypot(q[0] - x, q[1] - z) < 5)) return; this.d.c.push([x, z, k]); this.put(); this.keep(); this.game.d.audio.click(1.2); this.draw(); }
  private acts(): [string, () => void][] {
    if (this.rec) return [['Скасувати коло', () => this.stop()]]; const g = this.game, a: [string, () => void][] = [['Конус', () => this.add(0)], ['Шини', () => this.add(1)], [this.d.r ? 'Забрати рампу' : 'Рампа', () => { if (this.d.r) this.d.r = null; else { const p = g.d.car.phys, x = p.x + Math.sin(p.heading) * 5.5 - LOT.x, z = p.z + Math.cos(p.heading) * 5.5 - LOT.z; if (Math.hypot(x, z) > LOT.r - 8) { g.d.hud.toast('Рампі тісно: стань ближче до середини', 'bad'); return; } this.d.r = [Math.round(x * 10), Math.round(z * 10), Math.round(Math.atan2(Math.sin(p.heading), Math.cos(p.heading)) * 100)]; } this.put(); this.keep(); this.draw(); }]];
    if (this.d.c.length) a.push(['Прибрати останній', () => { this.d.c.pop(); this.put(); this.keep(); this.draw(); }]); a.push([this.race ? 'Нове коло' : 'Записати коло', () => { const p = g.d.car.phys; if (!this.inside()) return; this.rec = { p: [p.x - LOT.x, p.z - LOT.z], h: p.heading, len: 0, a: 0 }; this.draw(); g.d.hud.toast('Проїдь коло й повернись на це місце', 'big'); }]);
    if (this.race) a.push(['Заїзд', () => g.again(this.race!)], ['Надіслати', () => void this.send()]); if (this.d.c.length > 1 || this.race) a.push([this.dirty ? 'Точно все?' : 'Очистити', () => { if (!this.dirty) { this.dirty = true; this.draw(); setTimeout(() => { this.dirty = false; this.draw(); }, 3000); return; } this.d = none(); this.make(); this.put(); this.keep(); this.draw(); }]); return a;
  }
  private draw() {
    const g = this.game, p = g.d.car.phys, v = this.on && this.inside(2) && !g.busy && !g.ui.open && (!!this.rec || p.speed < 7) ? 1 : 0, A = v ? this.acts() : [], k = v ? A.map(a => a[0]).join() + (this.rec ? Math.round(this.rec.len) : '') + this.d.c.length : ''; if (k === this.shown) return; this.shown = k; this.el.className = v ? 'on' : ''; this.el.innerHTML = ''; if (!v) return;
    const t = document.createElement('p'); t.textContent = this.rec ? `Записую коло: ${Math.round(this.rec.len)} м` : `Твій майданчик${this.guest ? ' (траса з посилання)' : ''}${this.d.c.length ? `, ${this.d.c.length} з ${MAX}` : ''}`; this.el.append(t); const row = document.createElement('div'); A.forEach(([n, f], i) => { const b = document.createElement('button'); b.innerHTML = `${g.d.ctl.touch ? '' : `<i>${i + 1}</i>`}${n}`; b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); f(); }; row.append(b); }); this.el.append(row);
  }
  private key(c: string) { const m = /^(?:Digit|Numpad)([1-9])$/.exec(c); if (!m || this.el.className !== 'on') return false; const a = this.acts()[+m[1] - 1]; if (!a) return false; a[1](); return true; }
  // ---- посилання ----
  private async send() { const r = await share('Моя траса', 'Моя траса з конусів у Caliber Airlines. Проїдеш чисто?', `${location.origin}${location.pathname}?lot=${enc(this.d)}`); if (r === 'copied') this.game.d.hud.toast('Посилання скопійовано', 'good'); else if (r === 'fail') this.game.d.hud.toast('Не вдалося скопіювати', 'bad'); }
  /** чужа траса з адреси сторінки: своя лишається в збереженні */
  open(s: string) { const d = dec(s), g = this.game; if (!d || d.p.length < 16) { g.d.hud.toast('Траса в посиланні пошкоджена', 'bad'); return false; } this.guest = true; this.d = d; this.make(); if (!this.race) { this.guest = false; return false; } this.on = false; const w = this.race.path; g.d.spawn(w.p[0], w.p[1], '', Math.atan2(w.p[2] - w.p[0], w.p[3] - w.p[1])); this.near(); g.ui.card(`<small>Траса від друга</small><h2>Майданчик за «Рухом»</h2><p>Два кола, ${Math.round(w.len)} м, перешкод: ${d.c.length}. Збитий конус коштує 150 очок.</p>`, [{ t: 'Поїхали', k: 'main', on: () => g.again(this.race!) }, { t: 'Спершу роздивлюсь', on: () => { } }], 'ask'); return true; }
}
