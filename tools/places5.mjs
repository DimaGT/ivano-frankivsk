// Входи Прикарпатського університету й Промприладу: портик із колонами та скляний перший поверх. Запуск: node tools/places5.mjs, один раз після places4.
import fs from 'fs';
const DIR = new URL('../public/city/', import.meta.url), rd = f => JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8')), wr = (f, o) => fs.writeFileSync(new URL(f, DIR), JSON.stringify(o)), I = rd('index.json');
if (!I.p4) { console.log('спершу places4'); process.exit(1); } if (I.p5) { console.log('уже застосовано'); process.exit(0); } I.p5 = 1;
const inP = (p, x, z) => { let r = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) r = !r; return r; };
/* чанк, точка всередині, середина фасаду, вигляд, скільки метрів перед входом звільнити */
for (const [k, x, z, fx, fz, kind, n] of [['0_1', 87, 950, 84, 961.5, 2, 'Промприлад'], ['-2_1', -764, 860, -789.5, 840.5, 1, 'університет']]) {
  const [ci, cj] = k.split('_').map(Number), c = rd(k + '.json'), cx = v => (v - ci * 500) * 100, cz = v => (v - cj * 500) * 100, l = c.b.filter(b => b[4] === 40 && inP(b[0], cx(x), cz(z))); if (l.length !== 1) throw new Error(`${n}: знайдено ${l.length}`);
  const b = l[0], f = b[10], s = f[3], dx = fx - (f[0] / 100 + ci * 500), dz = fz - (f[1] / 100 + cj * 500), co = Math.cos(f[2]), si = Math.sin(f[2]); s.en = [+(dx * co + dz * si).toFixed(1), +(-dx * si + dz * co).toFixed(1), kind];
  let cut = 0; const R = kind === 1 ? 13 : 0; if (R) for (const key of ['trees', 'cars', 'kn', 'sm', 'ex']) if (c[key]) { const was = c[key].length; c[key] = c[key].filter(q => Math.hypot(q[0] / 100 + ci * 500 - fx, q[1] / 100 + cj * 500 - fz) > 11); cut += was - c[key].length; } wr(k + '.json', c); console.log(n, s.en, 'прибрано', cut);
}
wr('index.json', I);
