// Готові машини з public/cars: «дев'ятка» — модель mamont nikita, «копійка» — zhe_kan (Sketchfab, CC BY 4.0), спрощені tools/cars.mjs. Файл: довжина заголовка, JSON, позиції int16 (0,1 мм), нормалі int8, індекси uint16.
import * as THREE from 'three';

export type Parts = Record<string, THREE.BufferGeometry>;
const got = new Map<string, Promise<Parts>>();
/** частини за матеріалами гри: paint, glass, black, chrome, headL, turn, stop, white */
export function realCar(id: string): Promise<Parts> {
  let p = got.get(id); if (!p) { got.set(id, p = fetch(`./cars/${id}.bin`).then(r => { if (!r.ok) throw new Error(`${id} ${r.status}`); return r.arrayBuffer(); }).then(b => {
    const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { parts: { k: string; n: number; i: number; p: number; q: number; x: number }[] }, o = 4 + n, out: Parts = {};
    for (const q of H.parts) { const P = new Int16Array(b, o + q.p, q.n * 4), N = new Int8Array(b, o + q.q, q.n * 4), a = new Float32Array(q.n * 3), c = new Float32Array(q.n * 3); for (let i = 0; i < q.n; i++) for (let j = 0; j < 3; j++) { a[i * 3 + j] = P[i * 4 + j] / 10000; c[i * 3 + j] = N[i * 4 + j] / 127; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('normal', new THREE.BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.n * 2), 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + q.x, q.i), 1)); out[q.k] = g; } return out;
  })); p.catch(() => got.delete(id)); } return p;
}
/** легкі версії для потоку: чекаємо їх до того, як з'явиться трафік; не прийшли — лишаються намальовані кодом */
export const LITE: Record<string, Parts> = {};
export const loadLite = () => Promise.all(['2109', '2101'].map(k => realCar(k + '-lo').then(p => { LITE[k] = p; }).catch(() => { })));
