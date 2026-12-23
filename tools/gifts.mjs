// Подарунки з постійними номерами. Раніше їх розставляв браузер, і Chrome та Safari робили це по-різному; тепер місця рахуються один раз тут.
// Порядок збігається з тим, що був у Chrome, тож знайдене раніше не губиться.
const GIFTS = 60;
export function placeGifts(map, MIN, MAX) {
  const road = (x, z) => { let b = 1e12, o = [x, z, 0]; for (const [p, k] of map) { if (k > 3) continue; for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = dx * dx + dz * dz; if (L < 9) continue; const t = Math.max(.1, Math.min(.9, ((x - p[i - 2]) * dx + (z - p[i - 1]) * dz) / L)), X = p[i - 2] + dx * t, Z = p[i - 1] + dz * t, d = (X - x) ** 2 + (Z - z) ** 2; if (d < b) { b = d; o = [X, Z, Math.atan2(dx, dz)]; } } } return o; };
  let s = 4711; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, W = MAX[0] - MIN[0] - 300, H = MAX[1] - MIN[1] - 300, nx = 9, nz = 9, cells = Array.from({ length: nx * nz }, (_, i) => i).sort(() => rnd() - .5), out = [];
  for (const c of cells) { if (out.length >= GIFTS) break; const x = MIN[0] + 150 + (c % nx + .2 + rnd() * .6) * W / nx, z = MIN[1] + 150 + ((c / nx | 0) + .2 + rnd() * .6) * H / nz, p = road(x, z), a = rnd() < .5 ? 1.6 : -1.6; if (Math.hypot(p[0] - x, p[1] - z) > 220) continue; const g = [p[0] + Math.cos(p[2]) * a, p[1] - Math.sin(p[2]) * a]; if (out.every(q => Math.hypot(q[0] - g[0], q[1] - g[1]) > 120)) out.push(g); }
  const m = Math.min(...out.map(g => Math.min(g[0] - MIN[0], MAX[0] - g[0], g[1] - MIN[1], MAX[1] - g[1]))); console.log('подарунки', out.length, 'найближчий до краю, м:', Math.round(m)); return out.map(g => g.map(v => +v.toFixed(1)));
}
