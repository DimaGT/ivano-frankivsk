// Краї карти. На дорогах — пости й дорожні роботи, у полі — глибокий сніг, що гальмує лише рух назовні, далі завірюха. Невидимих стін і перенесень немає: з будь-якого місця можна розвернутись і поїхати назад.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, U } from '../scene/shared';
import type { ChunkManager, CityIndex } from '../map/ChunkManager';
import type { Car } from '../car/Car';

type Exit = CityIndex['exits'][number];
interface Post { e: Exit; mesh: THREE.Mesh; segs: [number, number, number, number][]; stop: [number, number] }
export const DEEP = 80; const CONC = 0x8d9298, RED = 0xc3201c, WHITE = 0xe9edf2, DARK = 0x23262b, AMBER = 0xff9a1e, SNOW = 0xdfe7f2, WOOD = 0x8a5a30, BLUE = 0x2a59a8;
const SAY = ['Далі не пущу, там %.', 'Документи є? А совість?', 'Розвертайся, файний занос був.', 'Дорогу замело, трактор буде завтра. Може.', 'Куди так летиш? Місто там, позаду.', 'Кави нема, цікавого теж нема. Вертайся.'], SMALL = ['Проїзду немає. Обʼїзд — там, звідки приїхав.', 'Копаємо. Коли закінчимо — невідомо.', 'Далі замело по пояс. Вертайся.'];

/** текст на знаках: один атлас на всі пости */
function atlas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256); g.textAlign = 'center'; g.textBaseline = 'middle';
  const sign = (y: number, bg: string, fg: string, t: string, cut = false) => { g.fillStyle = bg; g.fillRect(0, y, 448, 64); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(5, y + 5, 438, 54); g.fillStyle = fg; g.font = '700 36px Arial,sans-serif'; g.fillText(t, 224, y + 34, 410); if (cut) { g.strokeStyle = '#c3201c'; g.lineWidth = 7; g.beginPath(); g.moveTo(14, y + 56); g.lineTo(434, y + 8); g.stroke(); } };
  sign(0, '#f4f6fa', '#11151c', 'Івано-Франківськ', true); sign(64, '#f7c531', '#11151c', 'Проїзду немає'); sign(128, '#f7c531', '#11151c', 'Ремонт дороги'); sign(192, '#f4f6fa', '#11151c', 'СТОП  Перевірка');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
class Kit { // складає пост із простих деталей у одну геометрію: колір у вершинах, aE — світіння (1 — рівне, 2 — миготить)
  private p: THREE.BufferGeometry[] = []; private c = new THREE.Color();
  add(g: THREE.BufferGeometry, col: number, x: number, y: number, z: number, ry = 0, e = 0, row = -1) {
    if (ry) g.rotateY(ry); g.translate(x, y, z); if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count, C = new Float32Array(n * 3), E = new Float32Array(n).fill(e), uv = g.attributes.uv as THREE.BufferAttribute; this.c.setHex(col); for (let i = 0; i < n; i++) { this.c.toArray(C, i * 3); if (row < 0) uv.setXY(i, .95, .5); else uv.setXY(i, uv.getX(i) * .875, 1 - (row + 1 - uv.getY(i)) / 4); }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aE', new THREE.BufferAttribute(E, 1)); this.p.push(g); return this;
  }
  box(w: number, h: number, d: number, col: number, x: number, y: number, z: number, ry = 0, e = 0) { return this.add(new THREE.BoxGeometry(w, h, d), col, x, y + h / 2, z, ry, e); }
  /** щит, що дивиться назустріч тому, хто їде з міста */
  board(row: number, w: number, x: number, y: number, z: number) { this.add(new THREE.PlaneGeometry(w, w / 7).rotateY(Math.PI), 0xffffff, x, y, z - .035, 0, 0, row); return this.box(w + .06, w / 7 + .06, .05, DARK, x, y - w / 14 - .03, z); }
  pole(x: number, z: number, h: number) { return this.add(new THREE.CylinderGeometry(.045, .045, h, 6, 1, true), 0x9aa0a8, x, h / 2, z); }
  cone(x: number, z: number) { return this.add(new THREE.ConeGeometry(.17, .62, 7, 1, true), 0xf05a14, x, .36, z).add(new THREE.CylinderGeometry(.1, .125, .14, 7, 1, true), WHITE, x, .4, z).box(.4, .06, .4, 0xd84a10, x, 0, z); }
  /** бетонний блок із піднятими краями й снігом зверху */
  block(x: number, z: number, ry = 0) { const s = new THREE.Shape(); s.moveTo(-.42, 0); s.lineTo(.42, 0); s.lineTo(.3, .28); s.lineTo(.16, .85); s.lineTo(-.16, .85); s.lineTo(-.3, .28); const g = new THREE.ExtrudeGeometry(s, { depth: 2.2, bevelEnabled: false }).translate(0, 0, -1.1).rotateY(Math.PI / 2); this.add(g, CONC, x, 0, z, ry); return this.box(2.2, .07, .36, SNOW, x, .84, z, ry); }
  /** смугастий бар'єр */
  bar(x: number, z: number, w: number, y = .75, ry = 0) { const n = Math.max(2, Math.round(w / .5)), s = Math.sin(ry), c = Math.cos(ry); for (let i = 0; i < n; i++) { const o = (i + .5) / n * w - w / 2; this.box(w / n, .22, .05, i % 2 ? WHITE : RED, x + c * o, y, z - s * o, ry); } return this; }
  man(x: number, z: number, vest: number) { this.box(.34, .8, .24, 0x1d2430, x, 0, z).add(new THREE.CylinderGeometry(.2, .24, .72, 7), 0x26303f, x, 1.14, z).add(new THREE.CylinderGeometry(.235, .25, .42, 7, 1, true), vest, x, 1.18, z, 0, .35).add(new THREE.SphereGeometry(.12, 7, 5), 0xc89478, x, 1.63, z).add(new THREE.CylinderGeometry(.13, .14, .16, 7), 0x15181e, x, 1.75, z).box(.12, .56, .13, 0x26303f, x + .3, .92, z); return this.add(new THREE.CylinderGeometry(.04, .05, .3, 6).rotateX(Math.PI / 2), 0xffd9a0, x + .3, 1, z - .22, 0, 3); }
  build() { const g = mergeGeometries(this.p)!; g.computeVertexNormals(); g.computeBoundingSphere(); g.boundingSphere!.radius += 30; return g; }
}
/** кут огляду назовні: які міста лежать у той бік */
const whither = (h: number) => { const a = ((Math.atan2(Math.sin(h), -Math.cos(h)) * 57.3) + 360) % 360; return a < 35 || a > 335 ? 'Галич' : a < 120 ? 'Тисмениця' : a < 200 ? 'Надвірна' : a < 250 ? 'Богородчани' : 'Калуш'; }; // за годинниковою від півночі

export class Edge {
  root = new THREE.Group(); private posts = new Map<number, Post>(); private mat: THREE.Material; private t = 0; private stuck = 0; private warned = 0; private saidT = 0; private turnIn = 0; private turnT = 0; private done = 0; private k = 0; /** 0 — центр міста, 1 — самий край */ near = 0;
  say: (t: string, k?: string) => void = () => { }; /** чергові й трактор: рядок мовлення */ speak: (who: string, t: string) => void = () => { }; pull: () => void = () => { }; clean: () => void = () => { };
  constructor(private index: CityIndex, private city: ChunkManager, private road: (x: number, z: number) => [number, number, number]) {
    this.mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas(), roughness: .85 }), { key: 'post', vpars: 'attribute float aE; varying float vE;', vert: 'vE=aE;', fpars: 'varying float vE;', color: 'if(uSn<.9&&diffuseColor.r>.68&&diffuseColor.b-diffuseColor.r>.08) diffuseColor.rgb=mix(vec3(.10,.082,.06),diffuseColor.rgb,uSn); vec3 pc=diffuseColor.rgb;', emissive: 'float eb=vE>2.5?6.:vE>1.5?7.*step(.5,fract(uTime*1.1+vWP.x*.13)):vE; totalEmissiveRadiance+=pc*eb*(.25+.75*uNight);' });
    const m = index.min, M = index.max; U.uEdge.value.set(m[0], m[1], M[0], M[1]);
  }
  /** відстань до межі */
  dist(x: number, z: number) { const a = this.index.min, b = this.index.max; return Math.min(x - a[0], b[0] - x, z - a[1], b[1] - z); }
  private build(i: number): Post {
    const e = this.index.exits[i], [X, Z, h, w, big] = e, k = new Kit(), s = Math.sin(h), c = Math.cos(h), H = w / 2, segs: Post['segs'] = [], at = (x: number, z: number): [number, number] => [X + c * x + s * z, Z - s * x + c * z], line = (x0: number, z0: number, x1: number, z1: number) => segs.push([...at(x0, z0), ...at(x1, z1)]); let stop = 2;
    // точки перед постом беремо з самої вулиці: вона може повертати
    const back = (d: number, side: number): [number, number, number] => { let x = X, z = Z, a = h; for (let q = 0; q < d; q += 15) { const r = this.road(x - Math.sin(a) * 15, z - Math.cos(a) * 15); if (Math.hypot(r[0] - x, r[1] - z) < 24 && Math.hypot(r[0] - x, r[1] - z) > 6) { a = Math.atan2(x - r[0], z - r[1]); x = r[0]; z = r[1]; } else { x -= Math.sin(a) * 15; z -= Math.cos(a) * 15; } } x -= Math.cos(a) * side; z += Math.sin(a) * side; const dx = x - X, dz = z - Z; return [dx * c - dz * s, dx * s + dz * c, a - h]; };
    const sign = (row: number, d: number, W: number) => { const [x, z, a] = back(d, H + 1.7), g = new Kit(); g.pole(-W * .3, 0, 2.6).pole(W * .3, 0, 2.6).board(row, W, 0, 2.3, -.06); const q = g.build().rotateY(a).translate(x, 0, z); (k as any).p.push(q); };
    for (let j = 0; j < 4; j++) { const [x, z] = back(62 - j * 7, H - .5 - j * .35); k.cone(x, z); } { const [x, z] = back(66, H + .6); k.pole(x, z, 1.1).add(new THREE.SphereGeometry(.13, 7, 5), AMBER, x, 1.2, z, 0, 2); }
    if (big) { // блоки змійкою, шлагбаум, будка з теплим світлом, черговий
      sign(0, 140, 3.4); const gap = w * .46; for (const [z, sd] of [[-13, 1], [-6.5, -1]] as const) { const n = Math.max(1, Math.floor((w - gap) / 2.3)); for (let j = 0; j < n; j++) k.block(sd * (H - 1.15 - j * 2.3), z); line(sd * H, z, sd * (H - n * 2.3), z); }
      k.box(.34, 1.1, .34, 0x6a7078, -H - .5, 0, 1).bar(0, 1, w + 1, .92).box(.7, .5, .5, DARK, -H - 1.2, .8, 1); line(-H - 1.2, 1, H + .6, 1); stop = -1;
      const bx = -H - 3.4; k.box(2.2, .12, 2, CONC, bx, 0, -.4).box(2.1, .95, 1.9, BLUE, bx, .12, -.4).box(2.1, .5, 1.9, WHITE, bx, 1.95, -.4).box(2.5, .16, 2.3, 0x3a4048, bx, 2.45, -.4).box(2.4, .12, 2.2, SNOW, bx, 2.6, -.4).box(1.96, .88, 1.76, 0xffb45a, bx, 1.07, -.4, 0, .9); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(.12, .9, .12, WHITE, bx + a * 1, 1.07, -.4 + b * .9); line(bx - 1.1, -1.4, bx + 1.1, -1.4); line(bx + 1.1, -1.4, bx + 1.1, .6);
      k.man(-H + .5, -1.6, 0xd8f028).board(3, 2, H + 1.6, 1.7, .6).pole(H + 1.6, .7, 1.9).add(new THREE.SphereGeometry(.11, 7, 5), AMBER, -H - .5, 1.25, 1, 0, 2);
    } else { // малі вулиці: чотири простіші варіанти
      const v = Math.abs(Math.round(X * 7 + Z * 3)) % 4;
      if (v === 0) { k.bar(-w * .24, 0, w * .46, .8).bar(-w * .24, 0, w * .46, .35).bar(w * .24, -1, w * .46, .8).bar(w * .24, -1, w * .46, .35); for (const x of [-w * .45, -w * .04, w * .04, w * .45]) k.box(.08, 1.1, .5, 0x777d85, x, 0, x > 0 ? -1 : 0); k.add(new THREE.ConeGeometry(1.9, 1.3, 9), 0x4a3b2c, .6, .6, 3.2).add(new THREE.ConeGeometry(1.1, .5, 9), SNOW, .6, 1.05, 3.2).box(1.6, .05, 1.2, 0x15171b, -1.4, 0, 2.2); sign(2, 34, 2.4); }
      else if (v === 1) { for (let j = 0; j < 5; j++) { const x = -H - .6 + j * (w + 1.2) / 4, r = 1.7 + (j * 37 % 5) * .16; k.add(new THREE.SphereGeometry(r, 9, 5, 0, 6.2832, 0, 1.45).scale(1.15, .68, 1.1), SNOW, x, -.08, (j % 2) * .7, j); } k.box(.05, 1.3, .06, WOOD, .5, .7, -1).box(.42, .5, .04, 0xb8bcc2, .5, .55, -1); sign(1, 30, 2.4); }
      else if (v === 2) { this.tractor(k, 0, .4, Math.PI / 2); sign(1, 30, 2.4); }
      else { k.bar(0, 0, w + .4, .95).bar(0, 0, w + .4, .5); for (const x of [-H, 0, H]) k.box(.1, 1.25, .1, 0x777d85, x, 0, .08).box(.12, .1, 1, 0x777d85, x, 0, .08); for (const x of [-H + .3, H - .3]) k.add(new THREE.SphereGeometry(.11, 7, 5), AMBER, x, 1.36, .08, 0, 2); k.board(1, 2.6, 0, 1.55, 0); sign(1, 40, 2.2); }
      line(-H - 1, v === 0 ? -.6 : 0, H + 1, v === 0 ? -.6 : 0);
    }
    const mesh = new THREE.Mesh(k.build(), this.mat); mesh.castShadow = mesh.receiveShadow = true; mesh.rotation.y = h; mesh.position.set(X, (this.city.deck(X, Z)?.y || 0) + .02, Z); mesh.layers.set(1); return { e, mesh, segs, stop: at(0, stop) };
  }
  /** старенький трактор: кабіна, капот, труба, великі задні колеса */
  tractor(k: Kit, x: number, z: number, ry: number) {
    const s = Math.sin(ry), c = Math.cos(ry), P = (a: number, b: number): [number, number] => [x + c * a + s * b, z - s * a + c * b], B = (w: number, h: number, d: number, col: number, a: number, y: number, b: number, e = 0) => { const q = P(a, b); k.box(w, h, d, col, q[0], y, q[1], ry, e); };
    B(.8, .75, 1.7, 0xb5331f, 0, .75, 1.1); B(1.3, .5, 1.3, 0xb5331f, 0, .75, -.5); B(1.2, 1, 1.15, 0x9fc4d8, 0, 1.3, -.5, .12); B(1.35, .1, 1.35, 0xe8e4da, 0, 2.3, -.5); B(1.2, .1, 1.2, SNOW, 0, 2.4, -.5); B(.1, .9, .1, DARK, .25, 1.5, 1.4); B(.18, .18, .06, 0xffe2a8, .28, 1.2, 1.97, 1.6); B(.18, .18, .06, 0xffe2a8, -.28, 1.2, 1.97, 1.6); B(.14, .14, .14, AMBER, 0, 2.5, -.5, 2);
    for (const [a, r, w, b] of [[.75, .72, .34, -.6], [-.75, .72, .34, -.6], [.6, .42, .24, 1.45], [-.6, .42, .24, 1.45]]) { const q = P(a, b); k.add(new THREE.CylinderGeometry(r, r, w, 12).rotateZ(Math.PI / 2), 0x17181b, q[0], r, q[1], ry); k.add(new THREE.CylinderGeometry(r * .5, r * .5, w + .03, 8).rotateZ(Math.PI / 2), 0xd8b23a, q[0], r, q[1], ry); }
  }
  /** раз на кілька кадрів: які пости поруч */
  update(x: number, z: number) {
    if (this.k++ % 15) return; U.uEdge.value.z = this.index.max[0]; const E = this.index.exits; this.city.extraSegs.length = 0;
    for (let i = 0; i < E.length; i++) { const d = Math.hypot(E[i][0] - x, E[i][1] - z); let p = this.posts.get(i); if (d < 430 && !p) { p = this.build(i); this.posts.set(i, p); this.root.add(p.mesh); } else if (d > 520 && p) { this.root.remove(p.mesh); p.mesh.geometry.dispose(); this.posts.delete(i); } if (p && d < 90) this.city.extraSegs.push(...p.segs); }
  }
  /** сніг зійшов: поле розмокло */ mud = false;
  /** глибокий сніг, підказки, витягування; викликається 60 разів за секунду після кроку авто */
  step(dt: number, car: Car, playing: boolean) {
    const p = car.phys, a = this.index.min, b = this.index.max, d = this.dist(p.x, p.z); this.near = Math.max(0, Math.min(1, 1 - d / 110)); this.saidT -= dt; this.done -= dt; if (d > 170) { this.stuck = 0; this.turnIn = 0; return; }
    const r = this.city.road(p.x, p.z), main = !!r && r.edge < .6 && r.cls < 4, exit = this.index.exits.some(e => (p.x - e[0]) * Math.sin(e[2]) + (p.z - e[1]) * Math.cos(e[2]) > 0 && Math.hypot(e[0] - p.x, e[1] - p.z) < 75); let held = false;
    if (d < DEEP && (!main || exit) || d < 5) for (const [q, ax, s] of [[p.x - a[0], 'vx', -1], [b[0] - p.x, 'vx', 1], [p.z - a[1], 'vz', -1], [b[1] - p.z, 'vz', 1]] as [number, 'vx' | 'vz', number][]) {
      if (q >= DEEP) continue; const o = p[ax] * s, lim = main && !exit ? Math.max(0, q - 2) : Math.max(0, q - 12) * .22 + (q > 6 ? .3 : 0); if (o > lim) { p[ax] = (lim + (o - lim) * Math.exp(-dt * 2.6)) * s; held = true; }
    }
    if (held && playing) { if (this.warned < 1) { this.warned = 1; this.say(this.mud ? U.uGr.value > .5 ? 'Високі трави й рів. Далі не проїхати, повертай до міста' : 'Розмокле поле. Далі не проїхати, повертай до міста' : 'Глибокий сніг. Далі не проїхати, повертай до міста'); } this.stuck = p.speed < .7 && (p.throttle > .3) ? this.stuck + dt : Math.max(0, this.stuck - dt * 2); if (this.stuck > 5) { this.stuck = 0; this.pull(); } } else if (d > 100) this.warned = 0;
    if (!playing) return; for (const q of this.posts.values()) { // черговий
      const D = Math.hypot(q.stop[0] - p.x, q.stop[1] - p.z); if (D > 75) continue; const out = Math.cos(p.heading - q.e[2]); if (D < 17 && p.speed < 7 && this.saidT < 0) { this.saidT = 14; const L = q.e[4] ? SAY : SMALL, i = Math.random() * L.length | 0; this.speak(q.e[4] ? 'Черговий' : 'Дорожник', L[i].replace('%', whither(q.e[2]))); }
      // чистий розворот: заїхав носом назовні, вийшов боком назад і нічого не зачепив
      if (p.impact > 1.5) this.turnIn = 0; else if (out > .6 && p.speed > 6) this.turnIn = 1; else if (this.turnIn && p.drifting) this.turnT = .8; this.turnT -= dt; if (this.turnIn && out < -.6 && this.turnT > 0 && p.speed > 3) { this.turnIn = 0; if (this.done < 0) { this.done = 120; this.clean(); } }
    }
  }
}
