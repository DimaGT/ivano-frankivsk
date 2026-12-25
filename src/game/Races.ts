// Заїзди: старт у світлому колі, траса зі стрілкою й шевронами, смуга до медалі, фініш із карткою. Очки лише за рух до фінішу, тож кружляти на місці нема сенсу.
import type { DriftPhysics } from '../car/DriftPhysics';
import type { Score } from '../ui/Score';
import type { RaceRec, Save } from './Save';
import { clock, num } from '../ui/GameHud';
import type { Beacon } from './Beacons';
import type { Guide } from './Guide';
import { KINDS, TRACKS, trackPath, type Track } from './tracks';
import { pathAt, project, type Nav, type Path } from './Nav';

export const MEDALS = ['', 'бронза', 'срібло', 'золото'], PAY = [0, 200, 500, 1000];
/** очок на метр траси на «Реально»: бронза — половина новачків, золото — приблизно кожен десятий (за ботами різної вправності; після запуску звірити з живими людьми) */
const PER: Record<Track['kind'], [number, number, number]> = { track: [2, 10, 32], chain: [1.5, 8, 26], ring: [2, 7, 18], ice: [1.5, 5, 13], wall: [1.5, 5, 16], lap: [0, 0, 0] };
/** «Коло на час»: очки — зекономлені соті секунди; частки ліміту для бронзи, срібла й золота */
const LAP = [.33, .49, .615];
/** що більше допомагає машина, то вищий поріг: Автопілот, Легко, Реально, Профі */
const HELP = [2.4, 1.7, 1, .9];
const PACE: Record<Track['kind'], number> = { track: 7, chain: 7, ring: 5.5, ice: 4.5, wall: 5, lap: 4.6 };
/** результат для людини: очки, а в «Колі на час» — час */
export const show = (r: Race | null | undefined, v: number) => r?.kind === 'lap' ? clock(r.limit - v / 100) : num(v);
export interface Race extends Track { path: Path; th: [number, number, number]; limit: number; daily?: boolean }
export interface Result { race: Race; v: number; m: number; old?: RaceRec; rec: boolean; time: number; done: boolean; money: number; angle: number; run: number; lost: number; /** де востаннє обірвалось комбо */ lostAt?: [number, number] | null; assist: number }
export interface Run { race: Race; /** пройдено */ s: number; t: number; base: number; go: boolean; off: number; far: number; v: number; said: number; ghost: number[]; gt: number }

export class Races {
  /** їде хтось із компанії: рекорди, медалі й гроші власника не чіпаємо */ guest = false;
  list: Race[] = []; run: Run | null = null; onStart: (r: Race) => void = () => { }; onEnd: (r: Result) => void = () => { }; onQuit: () => void = () => { }; /** медаль здобута просто на трасі */ onMedal: (m: number) => void = () => { }; private lock = ''; private g = 0;
  constructor(private save: Save, private score: Score, private guide: Guide) { }
  load(nav: Nav) { this.list = []; for (const t of TRACKS) { const r = this.make(t, nav); if (r) this.list.push(r); else console.warn('траса', t.id); } this.freeze(this.ice); }
  /** без льоду на озері заїздів на ньому немає */ private ice = true; private kept: [number, Race][] = []; freeze(v: boolean) { this.ice = v; if (v) { for (const [i, r] of this.kept) if (!this.list.includes(r)) this.list.splice(i, 0, r); this.kept = []; } else this.list = this.list.filter((r, i) => r.kind !== 'ice' && r.kind !== 'lap' || !this.kept.push([i, r])); }
  make(t: Track, nav: Nav | null, path = trackPath(t, nav)): Race | null { if (!path) return null; const k = path.len * (t.k || 1), n = (v: number) => Math.round(v * k / 100) * 100; const limit = Math.round(path.len / PACE[t.kind] / 5) * 5 + 15; return { ...t, path, th: (t.kind === 'lap' ? LAP.map(q => Math.round(limit * q) * 100) : PER[t.kind].map(n)) as [number, number, number], limit }; }
  /** та сама траса з порогами для рівня керованості */ at(r: Race, assist: number): Race { const k = HELP[assist] ?? 1; return k === 1 || r.kind === 'lap' ? r : { ...r, th: r.th.map(v => Math.max(100, Math.round(v * k / 100) * 100)) as [number, number, number] }; }
  /** авто з тюнінгом, що міняє їзду: рекорди йдуть окремо */ tuned: () => boolean = () => false; private key(id: string, p: DriftPhysics) { return this.tuned() && p.assist ? id + '~' : id; } /** рекорд тим самим класом авто */ best(id: string, tuned = this.tuned()) { return this.save.d.races[tuned ? id + '~' : id]; }
  medal(id: string) { const R = this.save.d.races; return Math.max(R[id]?.m || 0, R[id + '~']?.m || 0); }
  rule(r: Race) { return KINDS[r.kind]; }
  /** чи можна почати одразу: якщо гравець уже кудись їде, гра спершу питає */ gate: (r: Race) => boolean = () => true;
  begin(r: Race, p: DriftPhysics) {
    r = this.at(r, p.assist);
    this.score.reset(true); this.run = { race: r, s: 0, t: 0, base: this.score.total, go: false, off: 0, far: 0, v: 0, said: 0, ghost: [], gt: 0 }; this.lock = r.id; this.g = 1; this.score.gain = 0; this.score.wallOnly = r.kind === 'wall';
    this.guide.set({ x: r.path.p[r.path.p.length - 2], z: r.path.p[r.path.p.length - 1], name: r.n, path: r.path }, p); this.onStart(r);
  }
  /** тихо припинити; повертає true, якщо заїзд ішов */
  cancel() { const r = this.run; if (!r) return false; this.run = null; this.score.gain = null; this.score.wallOnly = false; this.score.reset(); this.guide.set(null); this.onQuit(); return true; }
  /** найближчий заїзд: спершу ті, де ще немає медалі */
  nearest(x: number, z: number, skip = '') { let b: Race | null = null, bd = 1e9; for (const r of this.list) { if (r.id === skip) continue; const d = Math.hypot(r.path.p[0] - x, r.path.p[1] - z) + (this.medal(r.id) ? 2500 : 0) + (r.kind === 'track' ? 0 : 900); if (d < bd) { bd = d; b = r; } } return b; }
  step(dt: number, p: DriftPhysics) {
    const r = this.run; if (!r) { let on = ''; for (const q of this.list) { const d = Math.hypot(q.path.p[0] - p.x, q.path.p[1] - p.z); if (d < 13) on = q.id; if (d < 6.5 && this.lock !== q.id) { this.lock = q.id; if (this.gate(q)) this.begin(q, p); return; } } if (!on) this.lock = ''; return; }
    const w = r.race.path, V = p.speed; if (!r.go) { if (V > 1.5) r.go = true; else { this.score.gain = 0; return; } } r.t += dt;
    let [s, d] = project(w, p.x, p.z, Math.max(0, r.s - 4), r.s + 26 + V * .6);
    // зрізав кут чи вилетів: шукаємо себе трохи далі по трасі (у кільці — не далі половини кола)
    if (d > 24) { r.far += dt; if (r.far > .7) { const [s1, d1] = project(w, p.x, p.z, Math.max(0, r.s - 4), r.s + (r.race.kind === 'ring' || r.race.kind === 'lap' ? w.len / (r.race.laps || 1) * .45 : 240)); if (d1 < 14 || d1 < d - 12) { s = s1; d = d1; } } } else r.far = 0;
    const ds = d < 26 ? s - r.s : 0; if (ds > 0) r.s = s; r.off = d; const g = V > 1 ? Math.max(0, Math.min(1, ds / (V * dt))) : 0; this.g += (g - this.g) * .12; this.score.gain = d < 22 ? Math.min(1, this.g * 1.12) : 0;
    r.v = Math.max(0, r.race.kind === 'lap' ? (r.race.limit - r.t) * 100 : r.race.kind === 'chain' ? this.score.serieBest : this.score.total + this.score.cur - r.base); const m = this.level(r.race, r.v); if (m > r.said && r.race.kind !== 'lap') { r.said = m; this.onMedal(m); }
    if ((r.gt -= dt) <= 0) { r.gt += .1; if (r.ghost.length < 9000) r.ghost.push(p.x, p.z, p.heading); }
    if (d > 130) { r.off = d; if (r.far > 2) { this.cancel(); return; } }
    if (r.s >= w.len - 6 && d < 24) this.end(true, p); else if (r.t >= r.race.limit) this.end(false, p);
  }
  level(r: Race, v: number) { return r.th.filter(t => v >= t).length; }
  private end(done: boolean, p: DriftPhysics) {
    const r = this.run!, q = r.race, v = Math.round(r.v), own = !this.guest, id = this.key(q.id, p), old = own ? this.save.d.races[id] : undefined, m = done ? this.level(q, v) : 0, rec = done && v > (old?.s || 0); let money = 0;
    if (own) for (let k = 1; k <= m; k++) if (this.save.pay(PAY[k], `${q.daily ? 'daily' : q.id}:${k}${q.daily ? ':' + q.id : ''}`)) money += PAY[k];
    const o = { race: q, v, m, old: old && { ...old }, rec, time: r.t, done, money, angle: this.score.maxA, run: this.score.runBest, lost: this.score.lost, lostAt: this.score.lostAt, assist: p.assist }; if (own && done && (rec || m > (old?.m || 0))) this.save.d.races[id] = { s: Math.max(v, old?.s || 0), m: Math.max(m, old?.m || 0), a: rec ? p.assist : old!.a, t: Math.round(rec ? r.t : old!.t || r.t) }; this.save.touch();
    const g = r.ghost; this.run = null; this.score.gain = null; this.score.wallOnly = false; if (q.kind !== 'lap') this.score.total = r.base + v; this.score.reset(); this.guide.set(null); this.last = { id: q.id, v, g }; this.onEnd(o);
  }
  /** траєкторія останнього заїзду (10 точок за секунду) — для виклику другу */ last: { id: string; v: number; g: number[] } | null = null;
  beacons(x: number, z: number): Beacon[] {
    const o: Beacon[] = [], C: [number, number, number][] = [[.25, .7, 1.5], [1.25, .5, .18], [.85, .95, 1.15], [1.6, 1.0, .18]];
    if (this.run) { const w = this.run.race.path, e = pathAt(w, w.len); o.push({ x: e[0], z: e[1], r: 7, tall: 46, c: [1.5, .8, .25] }); if (!this.run.go || this.run.t < 1.5) o.push({ x: w.p[0], z: w.p[1], r: 6, tall: 0, c: C[0] }); return o; }
    for (const r of this.list) { const a = r.path.p[0], b = r.path.p[1]; if (Math.hypot(a - x, b - z) < 420) o.push({ x: a, z: b, r: 6, tall: 46, c: C[this.medal(r.id)] }); } return o;
  }
}
