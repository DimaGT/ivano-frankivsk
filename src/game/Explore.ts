// «Проїдь усе місто»: вулиці, якими проїхав, зафарбовуються на карті, у міста й районів є відсоток. Перенесення нічого не зафарбовує.
// Рахуємо клітинки 25 × 25 м, через які йдуть названі вулиці: після перебудови карти прогрес лишається на місці.
import { drawLogo } from '../ui/brand';
import type { Game } from './Game';
import { b64, unb64 } from './Save';
import { give, stamp } from '../film/frame';
import { num } from '../ui/GameHud';

/** Умовні центри районів. Де назву району на карті не підтверджено, стоїть назва головної вулиці. */
export const AREAS: [string, number, number][] = [['Центр', 0, 40], ['Вокзал', 800, -560], ['Парк і озеро', -1350, 850], ['Набережна', -1850, -650], ['Пасічна', -1400, -1850], ['Княгинин', -250, -1500], ['Надрічна', 850, -1900], ['Каскад', 1750, -900], ['Позитрон', 2250, -2050], ['Івасюка', 2150, 250], ['Микитинці', 1950, 1500], ['Хриплинська', 1000, 1600], ['Коновальця', -200, 1900], ['БАМ', -1950, 1900]];
const C = 25, STEP = 12.5, NZ = 256, NEAR = 12;
interface Cell { a: number; /** відрізки вулиць у клітинці: x0 z0 x1 z1 … */ s: number[] }

export class Explore {
  private cells = new Map<number, Cell>(); private bits: Uint8Array; private total: number[] = AREAS.map(() => 0); got: number[] = AREAS.map(() => 0); private tiles = new Map<number, Path2D>(); private dirty = false; private t = 0; private f = 0; private ox: number; private oz: number; private el = document.querySelector<HTMLElement>('#areas');
  /** зафарбували до цього порога: район, 0–2 */ onLevel: (a: number, k: number) => void = () => { };
  constructor(private game: Game) {
    const I = game.d.index, [ax, az] = I.min, [bx, bz] = I.max, E = 45; this.ox = ax; this.oz = az; this.bits = new Uint8Array(Math.ceil((Math.ceil((bx - ax) / C) + 1) * NZ / 8));
    for (const [p, k, n] of I.map) { if (k === 4 || n < 0) continue; for (let i = 2; i < p.length; i += 2) { const x0 = p[i - 2], z0 = p[i - 1], dx = p[i] - x0, dz = p[i + 1] - z0, L = Math.hypot(dx, dz), m = Math.max(1, Math.round(L / STEP)); for (let j = 0; j < m; j++) { const a = j / m, b = (j + 1) / m, x = x0 + dx * (a + b) / 2, z = z0 + dz * (a + b) / 2; if (x < ax + E || x > bx - E || z < az + E || z > bz - E) continue; const id = this.id(x, z); let c = this.cells.get(id); if (!c) { this.cells.set(id, c = { a: areaAt(x, z), s: [] }); this.total[c.a]++; } c.s.push(x0 + dx * a, z0 + dz * a, x0 + dx * b, z0 + dz * b); } } }
    this.load(); game.mods.push({ step: () => this.step() }); game.d.hud.seen = (x0, z0, x1, z1, f) => { for (const [k, p] of this.tiles) { const X = (k >> 8) * 500 + ax, Z = (k & 255) * 500 + az; if (X < x1 && X + 500 > x0 && Z < z1 && Z + 500 > z0) f(p); } };
    addEventListener('pagehide', () => this.keep()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.keep(); });
  }
  private id(x: number, z: number) { return Math.floor((x - this.ox) / C) * NZ + Math.floor((z - this.oz) / C); }
  /** зі збереження: на старті й після коду з іншого пристрою */
  load() { this.bits.fill(0); const s = this.game.save.d.seen; if (s) try { const b = unb64(s); for (let i = 0; i < Math.min(b.length, this.bits.length); i++) this.bits[i] = b[i]; } catch { } this.got.fill(0); this.tiles.clear(); for (const [id, c] of this.cells) if (this.bits[id >> 3] & 1 << (id & 7)) { this.got[c.a]++; this.paint(c); } this.plan(); }
  private keep() { if (!this.dirty) return; this.dirty = false; let n = this.bits.length; while (n && !this.bits[n - 1]) n--; this.game.save.d.seen = b64(this.bits.subarray(0, n)); this.game.save.touch(); this.game.save.flush(); }
  /** відкриті райони: решта їхніх вулиць на мапі пунктиром */ private todo = new Path2D(); private todoOn = false;
  private plan() { this.todo = new Path2D(); this.todoOn = false; for (const [id, c] of this.cells) { if (!this.game.save.flag('rev' + c.a) || this.bits[id >> 3] & 1 << (id & 7)) continue; this.todoOn = true; const S = c.s; for (let i = 0; i < S.length; i += 4) { this.todo.moveTo(S[i], S[i + 1]); this.todo.lineTo(S[i + 2], S[i + 3]); } } this.game.d.hud.todo = this.todoOn ? this.todo : null; }
  reveal(a: number) { this.game.save.flag('rev' + a, 1); this.plan(); }
  private paint(c: Cell) { const S = c.s, k = Math.floor((S[0] - this.ox) / 500) << 8 | Math.floor((S[1] - this.oz) / 500); let p = this.tiles.get(k); if (!p) this.tiles.set(k, p = new Path2D()); for (let i = 0; i < S.length; i += 4) { p.moveTo(S[i], S[i + 1]); p.lineTo(S[i + 2], S[i + 3]); } }
  pct(a: number) { return this.total[a] ? this.got[a] / this.total[a] : 0; }
  get all() { return this.got.reduce((s, v) => s + v, 0) / this.total.reduce((s, v) => s + v, 0); }
  /** наліпка району: 0 — ще нема, 1 — 25%, 2 — 50%, 3 — увесь (кілька дворів у глухих кутах пробачаємо) */
  level(a: number) { const p = this.pct(a); return p >= .97 ? 3 : p >= .5 ? 2 : p >= .25 ? 1 : 0; }
  private step() {
    if (this.f++ % 6) return; const G = this.game, p = G.d.car.phys; if (this.dirty && (this.t += .1) > 6) { this.t = 0; this.keep(); if (this.todoOn) this.plan(); } if (G.drove < 40 || p.speed < 1) return;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const id = this.id(p.x + i * C, p.z + j * C), c = this.cells.get(id); if (!c || this.bits[id >> 3] & 1 << (id & 7)) continue; const S = c.s; let hit = false; for (let k = 0; k < S.length && !hit; k += 4) { const dx = S[k + 2] - S[k], dz = S[k + 3] - S[k + 1], t = Math.max(0, Math.min(1, ((p.x - S[k]) * dx + (p.z - S[k + 1]) * dz) / (dx * dx + dz * dz || 1))); hit = Math.hypot(p.x - S[k] - dx * t, p.z - S[k + 1] - dz * t) < NEAR; } if (!hit) continue;
      const o = this.level(c.a), w = Math.floor(this.all * 20); this.bits[id >> 3] |= 1 << (id & 7); this.got[c.a]++; this.dirty = true; this.paint(c); const n = this.level(c.a), N = AREAS[c.a][0]; if (n > o) { G.d.hud.toast(n === 3 ? `${N}: проїхано все! Золота наліпка в ательє` : `${N}: ${n === 1 ? 25 : 50}% вулиць. Наліпка в ательє`, 'big'); G.d.audio.chime(4 + n * 2); this.keep(); this.onLevel(c.a, n); } const v = Math.floor(this.all * 20); if (v > w) G.d.hud.toast(`Проїхано ${v * 5}% Франківська`, 'combo'); }
  }
  /** місце на вулиці, якою ще не їздив, між r0 і r1 метрами: для таксі й доставки */
  blind(x: number, z: number, r0: number, r1: number): [number, number] | null { let b: [number, number] | null = null, n = 0; for (const [id, c] of this.cells) { if (this.bits[id >> 3] & 1 << (id & 7)) continue; const d = Math.hypot(c.s[0] - x, c.s[1] - z); if (d < r0 || d > r1) continue; if (Math.random() < 1 / ++n) b = [c.s[0], c.s[1]]; } return b; }
  /** рядок для плитки меню */ get whole() { return `проїхано ${this.all < .01 ? (this.all * 100).toFixed(1).replace('.', ',') : Math.floor(this.all * 100)}%`; }
  /** список районів у меню */
  draw() {
    if (!this.el) return; const pc = (v: number) => v > 0 && v < .01 ? '<1' : String(Math.floor(v * 100 + 1e-6)), rows = AREAS.map(([n], i) => ({ n, i, v: this.pct(i) })).sort((a, b) => b.v - a.v); this.el.innerHTML = `<p class="whole"><b>${pc(this.all)}%</b> міста проїхано</p><ul>${rows.map(r => `<li class="l${this.level(r.i)}"><span>${r.n}</span><i><b style="width:${(r.v * 100).toFixed(1)}%"></b></i><em>${pc(r.v)}%</em>${this.game.save.flag('rep' + r.i) ? `<small>втеч: ${this.game.save.flag('rep' + r.i)}</small>` : ''}</li>`).join('')}</ul><small>25, 50 і 100% району дають наліпку на двері. Вона з’явиться в ательє. Перенесення не рахується.</small>`;
    const b = document.createElement('button'); b.className = 'act'; b.textContent = 'Надіслати картку'; b.disabled = this.all < .001; b.onclick = () => { b.disabled = true; void this.send().finally(() => { b.disabled = false; }); }; this.el.append(b);
  }
  /** картка: карта міста з проїханими вулицями */
  async send() {
    this.keep(); const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, I = this.game.d.index, [ax, az] = I.min, [bx, bz] = I.max, F = '"Avenir Next","Segoe UI",Roboto,sans-serif', k = Math.min((W - 80) / (bx - ax), 880 / (bz - az)); g.fillStyle = '#0a1022'; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.roundRect(40, 250, W - 80, 900, 26); g.fillStyle = '#121a33'; g.fill(); g.clip(); g.translate(W / 2 - (ax + bx) / 2 * k, 700 - (az + bz) / 2 * k); g.scale(k, k); g.lineCap = g.lineJoin = 'round'; if (I.water) { g.fillStyle = '#1c2f5c'; g.beginPath(); for (const e of I.water) for (let i = 0; i < e.length; i += 2) i ? g.lineTo(e[i], e[i + 1]) : g.moveTo(e[i], e[i + 1]); g.fill(); }
    g.beginPath(); for (const [p, q] of I.map) { if (q === 4) continue; g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); } g.strokeStyle = '#53628c'; g.lineWidth = 13; g.stroke(); g.strokeStyle = '#58d0a0'; g.lineWidth = 19; for (const p of this.tiles.values()) g.stroke(p); g.restore();
    const pc = this.all * 100; g.fillStyle = '#fff'; g.font = `italic 800 104px ${F}`; g.fillText(`${pc < 1 ? pc.toFixed(1).replace('.', ',') : Math.floor(pc)}%`, 40, 138); const w = g.measureText(`${pc < 1 ? pc.toFixed(1).replace('.', ',') : Math.floor(pc)}%`).width; g.font = `700 46px ${F}`; g.fillText('Франківська', 66 + w, 92); g.fillText('я вже проїхав', 66 + w, 144); g.font = `500 30px ${F}`; g.fillStyle = '#ffb27a'; const top = AREAS.map(([n], i) => ({ n, v: this.pct(i) })).filter(q => q.v >= .01).sort((a, b) => b.v - a.v).slice(0, 4).map(q => `${q.n} ${Math.floor(q.v * 100)}%`).join('   '); g.fillText(top, 40, 208);
    g.fillStyle = '#8f9bb8'; g.fillText(`Боком: ${num(this.game.save.d.dm / 1000)} км, усього: ${num(this.game.save.d.km)} км`, 40, 1214); g.fillStyle = '#fff'; g.font = `italic 800 60px ${F}`; drawLogo(g, 'ember', 40, 1240, 62); g.textAlign = 'right'; g.font = `500 28px ${F}`; g.fillStyle = '#8f9bb8'; g.fillText('Карта: © OpenStreetMap', W - 40, 1296);
    const b = await new Promise<Blob | null>(f => c.toBlob(f, 'image/png')); if (!b) return; const r = await give(b, `caliber-airlines-misto-${stamp()}.png`, `Я проїхав ${pc < 1 ? 'перші вулиці' : Math.floor(pc) + '%'} Франківська`); if (r === 'saved') this.game.d.hud.toast('Картку збережено', 'rec');
  }
}
export const areaAt = (x: number, z: number) => { let b = 0, d = 1e9; AREAS.forEach(([, a, c], i) => { const q = Math.hypot(a - x, c - z) * (i ? 1 : .92); if (q < d) { d = q; b = i; } }); return b; };
