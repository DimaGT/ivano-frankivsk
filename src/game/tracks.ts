// Траси заїздів: на яких вулицях, якого виду й через які точки. Лінію між точками прокладає навігатор (Nav), тож вона завжди лежить на дорозі.
import { makePath, type Nav, type Path } from './Nav';

export type Kind = 'track' | 'chain' | 'ring' | 'ice' | 'wall' | 'lap';
export interface Track { id: string; n: string; kind: Kind; /** точки маршруту, xz */ via: number[]; /** точки — готова лінія, навігатор не потрібен */ raw?: boolean; laps?: number; /** множник порогів медалей: на вузьких вулицях і льоду очки даються важче */ k?: number; /** підказка на картці старту */ tip?: string }

export const KINDS: Record<Kind, [string, string]> = {
  track: ['Траса', 'Їдь боком від старту до фінішу. Очки йдуть лише за рух уперед'],
  chain: ['Ланцюг', 'Не дай комбо обірватись: рахується найдовша серія'],
  ring: ['Кільце', 'Три кола боком. Напрямок показують стрілки на дорозі'],
  ice: ['Лід', 'Зчеплення майже немає. Очки за кут, швидкість мала'],
  lap: ['Коло на час', 'Два кола льодом. Боком чи рівно — байдуже, рахується лише час'],
  wall: ['Впритул', 'Очки лише біля стін, бордюрів і парканів'],
};

export const TRACKS: Track[] = [
  { id: 'mazepy', n: 'Мазепи', kind: 'track', via: [-470, 262, -560, 317, -810, 640, -1040, 928] },
  { id: 'strilciv', n: 'Січових Стрільців', kind: 'track', via: [-380, 215, -235, 345, -15, 427, 300, 399] },
  { id: 'bulvar', n: 'Північний бульвар', kind: 'track', via: [-530, -365, -398, -688, -345, -723, -145, -752, 25, -789] },
  { id: 'halycka', n: 'Галицька', kind: 'track', via: [-91, -245, -143, -735, -250, -1080] },
  { id: 'naberezhna', n: 'Набережна', kind: 'chain', via: [-1560, -803, -1245, -1195, -1130, -1312, -900, -1392] },
  { id: 'ratusha', n: 'Ратуша', kind: 'ring', laps: 3, raw: true, via: [-79, -69, 2, -40, -25, 40, -35, 62, -35, 80, -75, 70, -123, 52, -113, 35, -93, -26] },
  { id: 'vokzal', n: 'Вокзал', kind: 'ring', laps: 3, raw: true, via: [754.5, -611.1, 743.6, -607.5, 736.8, -598.2, 736.8, -586.8, 743.6, -577.5, 754.5, -573.9, 765.4, -577.5, 772.2, -586.8, 772.2, -598.2, 765.4, -607.5] },
  { id: 'ozero', n: 'Міське озеро', kind: 'ice', raw: true, via: [-1655, 985, -1560, 905, -1450, 855, -1350, 905, -1275, 830, -1330, 730, -1440, 690, -1530, 775, -1605, 880] },
  { id: 'koloozero', n: 'Крижане коло', kind: 'lap', raw: true, laps: 2, via: [-1450, 855, -1350, 905, -1275, 830, -1330, 730, -1440, 690, -1530, 775, -1585, 850, -1545, 900] },
  { id: 'stare', n: 'Старе місто', kind: 'wall', via: [30, -250, 115, -165, 36, -98, -50, -113, -81, -117, -79, -69, -20, -48] },
  { id: 'pasichna', n: 'Пасічна', kind: 'track', via: [-1600, -1570, -1490, -1660, -1230, -1750, -1150, -1850, -1165, -2030, -1090, -2180] },
  { id: 'kaskad', n: 'Каскад', kind: 'track', via: [1540, -755, 1750, -945, 1835, -1035, 2280, -1052] },
  { id: 'pozytron', n: 'Позитрон', kind: 'track', via: [1720, -1490, 1965, -1810, 2130, -2020, 2290, -2215] },
  { id: 'bam', n: 'БАМ', kind: 'track', via: [-1700, 1490, -2130, 1815, -2150, 1905, -1990, 2095, -1880, 2160] },
  { id: 'mykytynci', n: 'Микитинецька', kind: 'track', via: [2060, 850, 1955, 1060, 2080, 1160, 1910, 1390, 1885, 1570] },
];

/** лінія траси: шматки маршруту між сусідніми точками; кільце повторюється стільки разів, скільки кіл */
export function trackPath(t: Track, nav: Nav | null): Path | null {
  let p: number[] = [], br: number[] = []; const v = t.via;
  if (t.raw) { const ring = t.kind === 'ring' || t.kind === 'lap'; p = smooth(v, ring); if (ring) { const one = p.slice(); for (let l = 1; l < (t.laps || 1); l++) p.push(...one); p.push(one[0], one[1]); } br = p.map(() => 0); }
  else {
    if (!nav) return null;
    for (let i = 0; i + 3 < v.length; i += 2) { const h = p.length > 3 ? Math.atan2(p[p.length - 2] - p[p.length - 4], p[p.length - 1] - p[p.length - 3]) : undefined, w = nav.route(v[i], v[i + 1], v[i + 2], v[i + 3], h); if (!w) return null; p.push(...w.p.slice(i ? 4 : 2, -2)); br.push(...w.br.slice(i ? 2 : 1, -1)); }
  }
  const w = makePath(p, br); return w.L.length > 2 ? w : null;
}
/** Кетмулл — Ром: плавна лінія через точки */
function smooth(v: number[], loop: boolean): number[] {
  const n = v.length / 2, at = (i: number, k: number) => v[(loop ? (i + n) % n : Math.max(0, Math.min(n - 1, i))) * 2 + k], out: number[] = [];
  for (let i = 0; i < (loop ? n : n - 1); i++) for (let s = 0; s < 6; s++) { const t = s / 6, f = (k: number) => { const a = at(i - 1, k), b = at(i, k), c = at(i + 1, k), d = at(i + 2, k); return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }; out.push(f(0), f(1)); }
  if (!loop) out.push(at(n - 1, 0), at(n - 1, 1)); return out;
}
