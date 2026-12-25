// Одне збереження на всю гру: гроші, подарунки, місця, рекорди, покупки. Має номер версії, переносить старі записи й дає код для іншого пристрою.
export interface RaceRec { /** очки */ s: number; /** медаль 0–3 */ m: number; /** рівень керованості, на якому зроблено рекорд */ a: number; /** фініш, с */ t?: number }
export interface SaveData {
  v: number; money: number; /** зароблено за весь час */ earned: number; gifts: number[]; places: string[]; races: Record<string, RaceRec>; streets: Record<string, RaceRec>; best: number; /** нагороди, які дають один раз */ paid: string[];
  home: [string, number, number] | null; own: string[]; /** що зараз стоїть на авто */ fit: Record<string, number | string>; flags: Record<string, number>; /** метри: проїхано, боком */ km: number; dm: number; daily: Record<string, number>; /** пофарбовані відрізки вулиць, base64 */ seen?: string; /** своя траса на майданчику за стадіоном */ lot?: string;
}
const KEY = 'if-drift-save', V = 1;
const fresh = (): SaveData => ({ v: V, money: 0, earned: 0, gifts: [], places: [], races: {}, streets: {}, best: 0, paid: [], home: null, own: [], fit: {}, flags: {}, km: 0, dm: 0, daily: {} });
const read = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

export class Save {
  d: SaveData; /** змінилися гроші: нова сума, різниця */ onMoney: (v: number, d: number) => void = () => { }; private dirty = false; private t = 0;
  constructor() {
    const s = read(KEY); this.d = clean(s);
    if (!s) { // перенесення старих записів: подарунки, місця й рекорди вулиць лишаються, медалі старої системи очок — ні
      const q = read('if-drift-quests'), r = read('if-drift-records'); if (q) { this.d.gifts = nums(q.gifts); this.d.places = strs(q.places); this.d.flags.veteran = 1; } if (q) { /* гроші за те, що вже знайдено */ this.d.gifts.forEach(i => this.d.paid.push('g:' + i)); this.d.places.forEach(n => this.d.paid.push('p:' + n)); this.d.money = this.d.earned = this.d.gifts.length * 50 + this.d.places.length * 30; } if (r) { this.d.best = +r.best || 0; this.d.flags.veteran = 1; for (const k in r.streets || {}) this.d.streets[k] = { s: +r.streets[k] || 0, m: 0, a: -1 }; } this.dirty = true;
    }
    addEventListener('pagehide', () => this.flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush(); }); this.flush();
  }
  touch() { this.dirty = true; if (!this.t) this.t = window.setTimeout(() => { this.t = 0; this.flush(); }, 800); }
  flush() { if (!this.dirty) return; this.dirty = false; try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { } }
  /** гроші: від'ємне — витратити; повертає false, якщо не вистачає */
  pay(v: number, why = ''): boolean { v = Math.round(v); if (!v) return true; if (this.d.money + v < 0) return false; if (why) { if (this.d.paid.includes(why)) return false; this.d.paid.push(why); } this.d.money += v; if (v > 0) this.d.earned += v; this.touch(); this.onMoney(this.d.money, v); return true; }
  has(id: string) { return this.d.own.includes(id); }
  flag(k: string, v?: number) { if (v !== undefined) { this.d.flags[k] = v; this.touch(); } return this.d.flags[k] || 0; }
  /** рядок для перенесення на інший пристрій */
  async code(): Promise<string> { this.flush(); const b = new TextEncoder().encode(JSON.stringify(this.d)); const z = 'CompressionStream' in window ? await pipe(b, new CompressionStream('deflate-raw')) : null; return (z ? 'IF1' : 'IF0') + b64(z || b); }
  /** додає чужий прогрес до свого: нічого не губиться, рекорд береться кращий */
  async load(code: string): Promise<boolean> {
    try {
      const c = code.trim(), b = unb64(c.slice(3)), raw = c.startsWith('IF1') ? await pipe(b, new DecompressionStream('deflate-raw')) : c.startsWith('IF0') ? b : null; if (!raw) return false;
      const o = clean(JSON.parse(new TextDecoder().decode(raw))), d = this.d, uni = <T>(a: T[], e: T[]) => [...new Set([...a, ...e])]; const best = (a: Record<string, RaceRec>, e: Record<string, RaceRec>) => { for (const k in e) if (!a[k] || e[k].s > a[k].s) a[k] = { ...e[k], m: Math.max(e[k].m, a[k]?.m || 0) }; else a[k].m = Math.max(a[k].m, e[k].m); };
      d.gifts = uni(d.gifts, o.gifts); d.places = uni(d.places, o.places); d.paid = uni(d.paid, o.paid); d.own = uni(d.own, o.own); best(d.races, o.races); best(d.streets, o.streets); d.best = Math.max(d.best, o.best); d.money = Math.max(d.money, o.money); d.earned = Math.max(d.earned, o.earned); d.km = Math.max(d.km, o.km); d.dm = Math.max(d.dm, o.dm); d.home ||= o.home; d.lot ||= o.lot; d.fit = { ...o.fit, ...d.fit }; d.flags = { ...o.flags, ...d.flags }; d.daily = { ...o.daily, ...d.daily }; d.seen = orSeen(d.seen, o.seen);
      this.dirty = true; this.flush(); return true;
    } catch (e) { console.warn('код збереження', e); return false; }
  }
}
/** проїхане на двох пристроях складається */
const orSeen = (a?: string, b?: string) => { if (!a || !b) return a || b; try { const p = unb64(a), q = unb64(b), o = new Uint8Array(Math.max(p.length, q.length)); for (let i = 0; i < o.length; i++) o[i] = (p[i] || 0) | (q[i] || 0); return b64(o); } catch { return a; } };
const nums = (a: any): number[] => Array.isArray(a) ? a.filter(v => Number.isFinite(v)) : [], strs = (a: any): string[] => Array.isArray(a) ? a.filter(v => typeof v === 'string') : [], num = (v: any) => Number.isFinite(v) ? v : 0;
const recs = (o: any): Record<string, RaceRec> => { const r: Record<string, RaceRec> = {}; if (o && typeof o === 'object') for (const k in o) if (o[k] && Number.isFinite(o[k].s)) r[k] = { s: o[k].s, m: num(o[k].m), a: num(o[k].a), ...(Number.isFinite(o[k].t) ? { t: o[k].t } : {}) }; return r; };
/** чужий чи пошкоджений запис не має зламати гру: беремо лише те, що має правильний вигляд */
function clean(s: any): SaveData {
  const d = fresh(); if (!s || typeof s !== 'object') return d;
  return { ...d, money: Math.max(0, Math.round(num(s.money))), earned: num(s.earned), gifts: nums(s.gifts), places: strs(s.places), races: recs(s.races), streets: recs(s.streets), best: num(s.best), paid: strs(s.paid), home: Array.isArray(s.home) && typeof s.home[0] === 'string' && Number.isFinite(s.home[1]) && Number.isFinite(s.home[2]) ? [s.home[0], s.home[1], s.home[2]] : null, own: strs(s.own), fit: s.fit && typeof s.fit === 'object' ? { ...s.fit } : {}, flags: s.flags && typeof s.flags === 'object' ? { ...s.flags } : {}, km: num(s.km), dm: num(s.dm), daily: s.daily && typeof s.daily === 'object' ? { ...s.daily } : {}, seen: typeof s.seen === 'string' ? s.seen : undefined, lot: typeof s.lot === 'string' && s.lot.length < 6000 ? s.lot : undefined };
}
async function pipe(b: Uint8Array, t: GenericTransformStream) { return new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(t as any)).arrayBuffer()); }
export function b64(b: Uint8Array) { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export function unb64(s: string) { const t = atob(s.replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; }

/** налаштування пристрою: у код перенесення не входять, бо телефон і комп'ютер різні */
export interface Prefs { vEng: number; /** голоси */ vVo: number; vMus: number; vBass: number; vib: number; sens: number; invX: number; invY: number; stay: number; shake: number; eco: number; size: number; mirror: number; tilt: number; auto: number; /** розкладка кнопок на телефоні */ pad: string; /** куди посунуто кнопки: частки екрана */ pos: Record<string, [number, number]>; gear: number; keys: Record<string, string>; radio: number; police: number; events: number; guest: number; season: number; sky: number; swear: number; /** вікна авто опущено */ win: number; /** розмір тексту 0–2, високий контраст, спокійний рух */ txt: number; hc: number; calm: number; /** ігрове кермо: [вісь, напрямок] і педалі [вісь, спокій, натиснуто] */ wheel: Wheel | null }
export interface Wheel { id: string; steer: [number, number]; gas: [number, number, number] | null; brake: [number, number, number] | null; up: number; down: number; hb: number }
const PK = 'ifd-prefs', P0: Prefs = { vEng: 1, vVo: 1, vMus: .7, vBass: .5, vib: 1, sens: 1, invX: 0, invY: 0, stay: 0, shake: 1, eco: 0, size: 1, mirror: 0, tilt: 0, auto: 0, pad: '', pos: {}, gear: 0, keys: {}, radio: -1, police: 1, events: 1, guest: 0, season: 0, sky: 0, swear: 0, win: 0, txt: 0, hc: 0, calm: 0, wheel: null };
export const prefs: Prefs = { ...P0, ...(read(PK) || {}) }; if (!prefs.pad) prefs.pad = prefs.tilt ? 'tilt' : 'stick'; if (!prefs.pos || typeof prefs.pos !== 'object') prefs.pos = {};
export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) { prefs[k] = v; try { localStorage.setItem(PK, JSON.stringify(prefs)); } catch { } }
