// Вивіски ОККО на Хриплинській за фото: «ОККО» на довгих сторонах навісу, «Hot cafe» на білій рамі магазину, «АВТОМИЙКА» над ролетою. Запуск безпечно повторювати.
import fs from 'node:fs'; const F = new URL('../public/city/signs.json', import.meta.url), J = JSON.parse(fs.readFileSync(F)), n0 = J.s.length;
J.s = J.s.filter(q => !(Math.hypot(q[0] - 1343, q[1] - 768) < 22 && q[3] < 7 && !q[8] && /^(ОККО|Hot cafe|АВТОМИЙКА)$/.test(q[6]))); const pal = 18, light = 0, r = v => +v.toFixed(3), add = (x, z, nx, nz, y, w, h, t, p) => J.s.push([r(x), r(z), r(Math.atan2(nx, nz)), y, w, h, t, p, 0]);
const a = -.297, c = Math.cos(a), s = Math.sin(a), P = (u, v) => [1344.19 + u * c - v * s, 762.12 + u * s + v * c];
for (const k of [1, -1]) { const [x, z] = P(4.56 * k, -5.4); add(x, z, c * k, s * k, 5.47, 4.3, .96, 'ОККО', pal); }
const wall = (A, B, t, o, y, w, h, txt, p) => { const l = Math.hypot(B[0] - A[0], B[1] - A[1]), dx = (B[0] - A[0]) / l, dz = (B[1] - A[1]) / l; add(A[0] + dx * t + dz * o, A[1] + dz * t - dx * o, dz, -dx, y, w, h, txt, p); };
wall([1330.9, 763.7], [1335, 777.2], 6.3, .7, 4.0, 2.7, .6, 'Hot cafe', light); wall([1347.2, 777.4], [1350, 786.4], 4.3, .38, 3.53, 2.5, .46, 'АВТОМИЙКА', pal);
fs.writeFileSync(F, JSON.stringify(J)); console.log('вивіски:', n0, '→', J.s.length);
