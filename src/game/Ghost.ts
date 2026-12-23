// Машина-привид: чужий заїзд із посилання або власний найкращий. Їде за записаною траєкторією, зіткнутися з нею не можна.
import type { Game } from './Game';
import { pack, unpack } from './Share';
import type { Actor } from './Fleet';
import { PAINTS } from '../car/CarModel';

const KEY = 'if-drift-ghosts', read = (): Record<string, [number, string]> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
export class Ghost {
  private a: Actor | null = null; private g: number[] | null = null; /** точок за секунду */ private hz = 4; private t = 0; private mine = read();
  constructor(private game: Game) {
    game.onRace.push(async r => { this.stop(); if (game.races.guest) return; const c = game.challenge; if (c?.g && c.id === r.id) { this.run(c.g, 4, PAINTS[c.car % PAINTS.length]?.[1] ?? 0x5a7fb0); return; } const m = this.mine[r.id]; if (!m || r.id === 'school') return; const g = await unpack(m[1]); if (g && game.races.run?.race.id === r.id) this.run(g, 4, 0x5a7fb0); });
    game.onFinish.push(o => { this.stop(); const L = game.races.last; if (!game.races.guest && o.done && L && o.race.id !== 'school' && o.v >= (this.mine[o.race.id]?.[0] || 0)) void pack(L.g).then(s => { if (!s) return; this.mine[o.race.id] = [o.v, s]; const k = Object.keys(this.mine).filter(q => q[0] === 'd' && q !== o.race.id); /* привиди старих «Дрифтів дня» не потрібні */ for (const q of k) if (/^d\d+$/.test(q)) delete this.mine[q]; try { localStorage.setItem(KEY, JSON.stringify(this.mine)); } catch { } }); }); game.onQuit.push(() => this.stop());
    game.mods.push({ step: dt => this.step(dt), reset: () => this.stop() });
  }
  private run(g: number[], hz: number, col: number) { this.stop(); this.g = g; this.hz = hz; this.t = 0; this.a = this.game.fleet.add('sport', col, g[0], g[1], g[2], { mode: 1 }); }
  stop() { this.game.fleet.remove(this.a); this.a = null; this.g = null; }
  private step(_dt: number) {
    const g = this.g, a = this.a, r = this.game.races.run; if (!g || !a || !r) return; this.t = r.t; const n = g.length / 3 - 1, s = Math.min(n, this.t * this.hz), k = Math.min(n - 1, Math.floor(s)), t = s - k, i = k * 3, j = i + 3; a.x = g[i] + (g[j] - g[i]) * t; a.z = g[i + 1] + (g[j + 1] - g[i + 1]) * t; a.h = g[i + 2] + Math.atan2(Math.sin(g[j + 2] - g[i + 2]), Math.cos(g[j + 2] - g[i + 2])) * t; a.y = this.game.d.city.deck(a.x, a.z)?.y || 0;
    /* не заважає дивитись: зовсім поруч привид ховається */ const p = this.game.d.car.phys; a.show = Math.hypot(a.x - p.x, a.z - p.z) > 3.2;
  }
}
