// Повтор: останні 20 секунд їзди з кількох камер. Записується не відео, а стан авто на кожному кроці, тож кадр можна зупинити, сфотографувати або зняти кліпом.
import * as THREE from 'three';
import type { Car } from '../car/Car';
import type { Fleet, Actor } from '../game/Fleet';
import type { Traffic } from '../map/Traffic';
import type { Spray, TireTrails } from '../atmosphere/TireTrails';
import type { GameAudio } from '../audio/Audio';
import { frame, give, keep, stamp } from './frame';

const HZ = 60, LEN = 20 * HZ, EX = 17, AF = 11, AN = 6, TF = 6, TN = 40;
export interface Deck { car: Car; fleet: Fleet; traffic: Traffic; spray: Spray; trails: TireTrails; audio: GameAudio; cam: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; blocked: (x: number, z: number, tx: number, tz: number) => number; /** розмір полотна під кліп; null — звичайний */ size: (w: number, h: number) => void; resize: () => void; street: () => string; low: () => boolean; said: (t: string, k?: string) => void; photo: () => void; note: () => string }
const CAMS = ['Режисер', 'Узбіччя', 'Дрон', 'Колесо', 'Бампер'], FORM: [string, number][] = [['9:16', 9 / 16], ['16:9', 16 / 9], ['1:1', 1]];

export class Replay {
  on = false; /** скільки кроків записано */ n = 0; private w = 0; private keys: string[]; private kind: boolean[] = []; private buf: Float32Array; private fa = new Float32Array(LEN * AN * AF); private fr: (Actor | null)[] = new Array(LEN * AN).fill(null); private ta = new Float32Array(LEN * TN * TF); private tr: any[] = new Array(LEN * TN).fill(null);
  private t = 0; private rate = 1; private play = true; private cam = 0; private save: { phys: number[]; ex: number[]; fleet: Actor[]; cars: any[]; keep: Float32Array | null } | null = null; private el: HTMLElement; private bar!: HTMLInputElement; private cut = { k: 0, until: 0, x: 0, y: 0, z: 0, side: 1, i: 0 }; private look = new THREE.Vector3(); private fov = 40; private rec: { m: MediaRecorder; c: HTMLCanvasElement; g: CanvasRenderingContext2D; parts: Blob[]; form: number; t0: number } | null = null; private form = 0; onOpen: () => void = () => { }; onClose: () => void = () => { }; private blob: Blob | null = null;
  constructor(private d: Deck) {
    const p = d.car.phys as any; this.keys = Object.keys(p).filter(k => typeof p[k] === 'number' || typeof p[k] === 'boolean').filter(k => k !== 'assist' && k !== 'manual' && k !== 'want'); this.kind = this.keys.map(k => typeof p[k] === 'boolean'); this.buf = new Float32Array(LEN * (this.keys.length + EX)); this.el = document.createElement('div'); this.el.id = 'reel'; document.body.append(this.el);
  }
  clear() { this.n = this.w = 0; }
  get seconds() { return this.n / HZ; }
  private ex(c: any): number[] { return [c.y, c.tx, c.tz, ...c.hy, c.roll, c.pitch, c.heat, c.brake, c.hb ? 1 : 0, c.jolt, c.surfs[0].kind, c.surfs[1].kind, c.surfs[2].kind, c.surfs[3].kind]; }
  /** крок гри: записати */
  push() {
    if (this.on) return; const { car, fleet, traffic } = this.d, p = car.phys as any, S = this.keys.length + EX, o = this.w * S, B = this.buf; this.keys.forEach((k, i) => { B[o + i] = +p[k]; }); B.set(this.ex(car), o + this.keys.length);
    let j = 0; for (let i = 0; i < AN; i++) this.fr[this.w * AN + i] = null; for (const a of fleet.list) { if (j >= AN) break; if (!a.show || Math.abs(a.x - p.x) > 90 || Math.abs(a.z - p.z) > 90) continue; this.fa.set([a.x, a.z, a.h, a.y, a.vx, a.vz, a.brake, a.turn, a.slide, a.roll, a.neon], (this.w * AN + j) * AF); this.fr[this.w * AN + j++] = a; }
    j = 0; for (const c of traffic.cars) { if (j >= TN) break; this.ta.set([c.x, c.z, c.h, c.y, c.brake, c.turn], (this.w * TN + j) * TF); this.tr[this.w * TN + j++] = c; } for (; j < TN; j++) this.tr[this.w * TN + j] = null; this.w = (this.w + 1) % LEN; this.n = Math.min(LEN, this.n + 1);
  }
  private idx(i: number) { return (this.w - this.n + Math.max(0, Math.min(this.n - 1, i)) + LEN * 2) % LEN; }
  private apply(i: number) {
    const { car, fleet, traffic } = this.d, p = car.phys as any, c = car as any, k = this.idx(i), S = this.keys.length + EX, B = this.buf, o = k * S; if (this.t0 !== i) c.prev = { x: p.x, z: p.z, h: p.heading }; c.py = c.y; this.keys.forEach((q, j) => { p[q] = this.kind[j] ? B[o + j] > .5 : B[o + j]; }); let e = o + this.keys.length; c.y = B[e++]; c.tx = B[e++]; c.tz = B[e++]; for (let j = 0; j < 4; j++) c.hy[j] = B[e++]; c.roll = B[e++]; c.pitch = B[e++]; c.heat = B[e++]; c.brake = B[e++]; c.hb = B[e++] > .5; c.jolt = B[e++]; for (let j = 0; j < 4; j++) c.surfs[j] = { mu: 1, drag: 0, kind: B[e++] };
    if (Math.hypot(c.prev.x - p.x, c.prev.z - p.z) > 3) c.prev = { x: p.x, z: p.z, h: p.heading }; car.wheels();
    fleet.begin(); const L: Actor[] = []; for (let j = 0; j < AN; j++) { const a = this.fr[k * AN + j]; if (!a) continue; const f = (k * AN + j) * AF, A = this.fa; a.x = A[f]; a.z = A[f + 1]; a.h = A[f + 2]; a.y = A[f + 3]; a.vx = A[f + 4]; a.vz = A[f + 5]; a.brake = A[f + 6]; a.turn = A[f + 7]; a.slide = A[f + 8]; a.roll = A[f + 9]; a.neon = A[f + 10]; a.show = true; if (Math.hypot(a.x - a.px, a.z - a.pz) > 3) { a.px = a.x; a.pz = a.z; a.ph = a.h; } L.push(a); } fleet.list.length = 0; fleet.list.push(...L);
    const T: any[] = []; for (let j = 0; j < TN; j++) { const a = this.tr[k * TN + j]; if (!a) break; const f = (k * TN + j) * TF, A = this.ta; a.px = a.x; a.pz = a.z; a.ph = a.h; a.x = A[f]; a.z = A[f + 1]; a.h = A[f + 2]; a.y = A[f + 3]; a.brake = A[f + 4]; a.turn = A[f + 5]; if (Math.hypot(a.x - a.px, a.z - a.pz) > 3) { a.px = a.x; a.pz = a.z; a.ph = a.h; } T.push(a); } traffic.cars.length = 0; traffic.cars.push(...T);
  }
  private t0 = -1;
  open(from = 0) {
    if (this.on || this.n < HZ * 2) { if (!this.on) this.d.said('Повтор з’явиться, щойно трохи проїдеш'); return; } const { car, fleet, traffic } = this.d, p = car.phys as any; this.save = { phys: this.keys.map(k => +p[k]), ex: this.ex(car), fleet: fleet.list.map(a => ({ ...a, circ: undefined })), cars: traffic.cars.map((c: any) => ({ c, s: [c.x, c.z, c.h, c.y, c.brake, c.turn] })), keep: null }; (this.save as any).refs = fleet.list.slice();
    this.on = true; this.onOpen(); document.body.classList.add('reel'); this.t = from; this.play = true; this.rate = 1; this.cut.until = 0; this.cut.i = 0; this.d.trails.clear(); this.ui(); this.seek(from);
  }
  close() {
    if (!this.on) return; if (this.rec) this.stopRec(true); const { car, fleet, traffic } = this.d, p = car.phys as any, c = car as any, s = this.save!; this.on = false; this.keys.forEach((k, i) => { p[k] = this.kind[i] ? s.phys[i] > .5 : s.phys[i]; }); [c.y, c.tx, c.tz] = s.ex; for (let j = 0; j < 4; j++) c.hy[j] = s.ex[3 + j]; c.roll = s.ex[7]; c.pitch = s.ex[8]; c.heat = s.ex[9]; c.prev = { x: p.x, z: p.z, h: p.heading }; c.py = c.y; car.wheels();
    fleet.list.length = 0; ((s as any).refs as Actor[]).forEach((a, i) => { const q = s.fleet[i], ci = a.circ; Object.assign(a, q); a.circ = ci; a.px = a.x; a.pz = a.z; a.ph = a.h; fleet.list.push(a); }); traffic.cars.length = 0; for (const { c: a, s: q } of s.cars) { [a.x, a.z, a.h, a.y, a.brake, a.turn] = q; a.px = a.x; a.pz = a.z; a.ph = a.h; traffic.cars.push(a); }
    this.save = null; this.d.trails.clear(); this.el.className = ''; this.el.innerHTML = ''; document.body.classList.remove('reel'); this.d.resize(); this.d.cam.up.set(0, 1, 0); this.onClose();
  }
  private seek(i: number) { this.t = Math.max(0, Math.min(this.n - 1, i)); this.t0 = Math.floor(this.t); this.apply(this.t0); const c = this.d.car as any, p = c.phys; c.prev = { x: p.x, z: p.z, h: p.heading }; }
  /** крок 1/60 замість фізики; повертає, чи рухається світ */
  step() { if (!this.play) return false; const o = Math.floor(this.t); this.t += this.rate; if (this.t >= this.n - 1) { if (this.rec) { this.stopRec(false); } this.t = 0; this.seek(0); this.cut.until = 0; this.d.trails.clear(); return false; } const k = Math.floor(this.t); if (k !== o) { this.apply(k); this.t0 = k; } this.d.trails.update(this.d.car); return k !== o; }
  get moving() { return this.play; }
  /** камера повтору */
  shoot(dt: number, al: number) {
    void al; const { car, cam } = this.d, p = car.phys, g = car.group.position, h = car.group.rotation.y, s = Math.sin(h), c = Math.cos(h), C = this.cut, T = this.t; let m = this.cam;
    if (m === 0) { if (T >= C.until || T < C.i) { C.i = T; const seq = [1, 2, 3, 1, 4, 2], left = (this.n - T) / HZ; C.k = seq[Math.floor(T / this.n * seq.length * .999)] || 1; C.until = Math.min(this.n, T + (left < 4.5 ? left : 2.6 + (Math.floor(T) % 5) * .28) * HZ); C.x = 0; } m = C.k; }
    const at = (px: number, py: number, pz: number, lx: number, ly: number, lz: number, f: number, snap: boolean) => { const k = snap ? 1 : 1 - Math.exp(-dt * 7); this.look.lerp(new THREE.Vector3(lx, ly, lz), k); this.fov += (f - this.fov) * (snap ? 1 : 1 - Math.exp(-dt * 3)); cam.up.set(0, 1, 0); cam.position.set(px, py, pz); cam.lookAt(this.look); if (cam.near !== .15 || Math.abs(cam.fov - this.fov) > .01) { cam.near = .15; cam.fov = this.fov; cam.updateProjectionMatrix(); } }, f = this.lastM !== m; this.lastM = m;
    if (m === 1) { /* штатив на узбіччі, трохи попереду: авто пролітає повз */ if (!C.x && !C.z || f || Math.hypot(C.x - g.x, C.z - g.z) > 34 || this.tripT > T) { const j = this.idx(Math.min(this.n - 1, Math.floor(T + 62))), o = j * (this.keys.length + EX), ix = this.keys.indexOf('x'), iz = this.keys.indexOf('z'), X = this.buf[o + ix], Z = this.buf[o + iz], dx = X - g.x, dz = Z - g.z, L = Math.hypot(dx, dz) || 1, ux = L > 1 ? dx / L : s, uz = L > 1 ? dz / L : c; C.side = -C.side; const w = 4.7, tx = X - uz * w * C.side, tz = Z + ux * w * C.side, fr = this.d.blocked(X, Z, tx, tz), k = Math.min(1, fr / w); C.x = X + (tx - X) * k; C.z = Z + (tz - Z) * k; C.y = 1.55; /* вище за огорожу */ this.tripT = T; at(C.x, g.y + C.y, C.z, g.x, g.y + .7, g.z, 40, true); return; } const D = Math.hypot(C.x - g.x, C.z - g.z); at(C.x, g.y + C.y, C.z, g.x, g.y + .7, g.z, Math.max(20, Math.min(56, 300 / Math.max(5, D))), false); }
    else if (m === 2) { const a = h + Math.PI + .5 + Math.sin(T / HZ * .35) * .7, r = 9.5; at(g.x + Math.sin(a) * r, g.y + 7.6, g.z + Math.cos(a) * r, g.x + s * 1.2, g.y + .4, g.z + c * 1.2, 46, f); }
    else if (m === 3) { const sd = (q: number) => [g.x - s * 2.9 + c * 1.62 * q, g.z - c * 2.9 - s * 1.62 * q], free = (q: number) => { const [a, b] = sd(q); return this.d.blocked(g.x, g.z, a, b); }, w0 = p.slip >= 0 ? 1 : -1, q = f ? (free(w0) >= free(-w0) - .3 ? w0 : -w0) : this.wheel, [X, Z] = sd(q), o = 1.62 * q; this.wheel = q; at(X, g.y + .46, Z, g.x + s * .9 + c * o * .72, g.y + .5, g.z + c * .9 - s * o * .72, 62, true); cam.rotateZ(Math.max(-.12, Math.min(.12, p.slip * .16))); }
    else { const b = this.d.blocked(g.x, g.z, g.x + s * 5, g.z + c * 5); at(g.x + s * Math.min(4.6, b), g.y + .62, g.z + c * Math.min(4.6, b), g.x - s * 1.4, g.y + .82, g.z - c * 1.4, 54, true); }
    this.bar && document.activeElement !== this.bar && (this.bar.value = String(Math.floor(T)));
  }
  private lastM = -1; private wheel = 1; private tripT = 0;
  // ---- кліп ----
  /** після малювання кадру: скласти його з підписом у полотно запису */
  grab() { const R = this.rec; if (!R) return; const W = R.c.width, H = R.c.height; R.g.drawImage(this.d.canvas, 0, 0, W, H); frame(R.g, W, H, { card: false, street: this.d.street(), sign: true, note: this.d.note() }); const b = this.el.querySelector<HTMLElement>('.go i'); if (b) b.style.width = (this.t / this.n * 100).toFixed(1) + '%'; }
  static mime() { const M = (window as any).MediaRecorder; if (!M || !HTMLCanvasElement.prototype.captureStream) return ''; return ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(t => M.isTypeSupported(t)) || ''; }
  private startRec() {
    const mime = Replay.mime(); if (!mime || this.rec) return; const a = FORM[this.form][1], low = this.d.low(), S = low ? 720 : 1080, w = a >= 1 ? Math.round(S * a / 2) * 2 : S, h = a >= 1 ? S : Math.round(S / a / 2) * 2, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { alpha: false })!; this.d.size(w, h); const st = c.captureStream(30), au = this.d.audio.tap(true); if (au) for (const t of au.getAudioTracks()) st.addTrack(t);
    const m = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: low ? 7e6 : 14e6, audioBitsPerSecond: 160e3 }), R = this.rec = { m, c, g, parts: [] as Blob[], form: this.form, t0: performance.now() }; m.ondataavailable = e => { if (e.data.size) R.parts.push(e.data); }; m.onstop = () => { st.getTracks().forEach(t => t.stop()); this.d.audio.tap(false); if ((R as any).drop || !this.on) return; this.blob = new Blob(R.parts, { type: mime.split(';')[0] }); this.done(); };
    this.seek(0); this.cut.until = 0; this.play = true; this.rate = 1; m.start(500); this.el.classList.add('busy'); this.el.querySelector('.go span')!.textContent = 'Записуємо…';
  }
  private stopRec(drop: boolean) { const R = this.rec; if (!R) return; this.rec = null; (R as any).drop = drop; this.play = false; try { R.m.stop(); } catch { } this.d.resize(); this.view(); this.el.classList.remove('busy'); const s = this.el.querySelector('.go span'); if (s) s.textContent = 'Зберегти кліп'; }
  private done() {
    const b = this.blob!, nm = `caliber-airlines-${stamp()}.${/mp4/.test(b.type) ? 'mp4' : 'webm'}`, u = URL.createObjectURL(b), d = document.createElement('div'), v = document.createElement('video'), q = document.createElement('div'); d.className = 'shotDone'; v.src = u; v.controls = v.loop = v.playsInline = v.autoplay = true; q.className = 'btns'; const add = (t: string, f: () => void, main = false) => { const e = document.createElement('button'); e.className = 'act' + (main ? ' main' : ''); e.textContent = t; e.onclick = f; q.append(e); }, end = () => { v.pause(); URL.revokeObjectURL(u); d.remove(); this.shown = null; this.play = true; };
    if (navigator.canShare?.({ files: [new File([b], nm, { type: b.type })] })) add('Поділитися', () => void give(b, nm, 'Caliber Airlines, ' + (this.d.street() || 'Івано-Франківськ')), true); add('Зберегти', () => { keep(b, nm); this.d.said('Кліп збережено'); }, !q.children.length); add('Назад до повтору', end); d.append(v, q); document.body.append(d); this.shown = end;
  }
  private shown: (() => void) | null = null;
  /** чорні поля показують, що потрапить у кліп */
  private view() { const a = FORM[this.form][1], W = innerWidth, H = innerHeight, w = Math.min(W, H * a), h = w / a, s = this.el.querySelector<HTMLElement>('.mask'); if (s) { s.style.width = w + 'px'; s.style.height = h + 'px'; } }
  key(c: string) { if (!this.on) return false; if (c === 'Escape' || c === 'KeyK') { if (this.shown) this.shown(); else if (this.rec) this.stopRec(true); else this.close(); } else if (c === 'Space' && !this.rec) this.toggle(); else if (c === 'KeyC' && !this.rec) { this.cam = (this.cam + 1) % CAMS.length; this.cut.until = 0; this.marks(); } else if (c === 'KeyO' && !this.rec) this.snap(); return true; }
  private toggle() { this.play = !this.play; const b = this.el.querySelector('.pp'); if (b) b.textContent = this.play ? 'Пауза' : 'Далі'; }
  private snap() { this.play = false; this.d.photo(); }
  private marks() { this.el.querySelectorAll('.cams button').forEach((b, i) => b.classList.toggle('on', i === this.cam)); this.el.querySelectorAll('.form button').forEach((b, i) => b.classList.toggle('on', i === this.form)); }
  private ui() {
    const E = this.el; E.className = 'on'; E.innerHTML = '<div class="mask"></div><div class="panel"><input type="range" aria-label="Момент"><div class="rowz"><button class="act pp">Пауза</button><div class="seg cams"></div><button class="act slow">½</button><button class="act ph">Фото</button></div><div class="rowz two"><div class="seg form"></div><button class="go"><i></i><span>Зберегти кліп</span></button><button class="act cl">Закрити</button></div></div>'; const $ = <T extends HTMLElement>(s: string) => E.querySelector<T>(s)!; this.bar = $<HTMLInputElement>('input'); this.bar.min = '0'; this.bar.max = String(this.n - 2); this.bar.oninput = () => { this.play = false; $('.pp').textContent = 'Далі'; this.cut.until = 0; this.seek(+this.bar.value); }; this.bar.onchange = () => this.bar.blur();
    $('.pp').onclick = () => this.toggle(); $('.slow').onclick = () => { this.rate = this.rate === 1 ? .5 : 1; $('.slow').classList.toggle('main', this.rate < 1); }; $('.slow').setAttribute('aria-label', 'Удвічі повільніше'); $('.ph').onclick = () => this.snap(); $('.cl').onclick = () => this.close(); CAMS.forEach((n, i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { this.cam = i; this.cut.until = 0; this.marks(); }; $('.cams').append(b); }); FORM.forEach(([n], i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { this.form = i; this.marks(); this.view(); }; $('.form').append(b); });
    const go = $('.go'); if (Replay.mime()) go.onclick = () => this.startRec(); else go.replaceWith(Object.assign(document.createElement('span'), { className: 'no', textContent: 'Цей браузер не вміє записувати кліпи' })); if (!this.form && innerWidth > innerHeight) this.form = 0; this.marks(); this.view();
  }
}
