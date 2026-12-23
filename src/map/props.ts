// Інстансовані об'єкти: дерева, ліхтарі, світлофори, засніжені припарковані авто.
import * as THREE from 'three';
import { makeParked, farParked, CAR_COL, CAR_GLOSS } from './carModels';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, terrain, TERR, TU, U } from '../scene/shared';
import { KINDS, spruceGeometry, spruceMaterial } from './spruce';

/** без снігу шапки на ліхтарях і поручнях темні */ const NOCAP = 'if(uSn<.9&&diffuseColor.r>.55&&diffuseColor.b-diffuseColor.r>.12) diffuseColor.rgb=mix(vec3(.05),diffuseColor.rgb,uSn);';
const paint = (g: THREE.BufferGeometry, r: number, gr: number, b: number, k = 0) => { if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count, c = new Float32Array(n * 3), a = new Float32Array(n); for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = gr; c[i * 3 + 2] = b; a[i] = k; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aK', new THREE.BufferAttribute(a, 1)); g.deleteAttribute('uv'); return g; };
const cyl = (r0: number, r1: number, h: number, s: number) => new THREE.CylinderGeometry(r1, r0, h, s, 1, true).translate(0, h / 2, 0);

/** тонка гілочка — один трикутник уздовж +y: здалеку не відрізнити, а дерево втричі легше */
const twig = (r: number, h: number, a = 0) => { const g = new THREE.BufferGeometry(), c = Math.cos(a) * r * 1.5, s = Math.sin(a) * r * 1.5; g.setAttribute('position', new THREE.Float32BufferAttribute([-c, 0, -s, c, 0, s, 0, h, 0], 3)); g.computeVertexNormals(); return g; };
function bareTree(seed: number) {
  let s = seed; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const parts: THREE.BufferGeometry[] = [];
  const br = (p: THREE.Vector3, d: THREE.Vector3, len: number, r: number, lvl: number) => {
    const g = lvl === 3 ? twig(r, len * 1.12, parts.length) : cyl(r, r * .62, len, lvl === 0 ? 6 : 3); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); g.translate(p.x, p.y, p.z); parts.push(paint(g, .055, .045, .04, lvl));
    if (lvl >= 3) return; const e = p.clone().addScaledVector(d, len), n = lvl === 0 ? 5 : lvl === 1 ? 4 : 4;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R() * 1.2, t = lvl === 0 ? .55 + R() * .45 : .4 + R() * .6, sp = .55 + R() * .5; const u = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); const nd = d.clone().addScaledVector(u, sp).add(new THREE.Vector3(0, .22, 0)).normalize(); br(p.clone().lerp(e, t), nd, len * (.52 + R() * .2), r * .5, lvl + 1); }
  };
  br(new THREE.Vector3(), new THREE.Vector3(R() * .06, 1, R() * .06).normalize(), 3.1, .17, 0); return mergeGeometries(parts)!;
}
/** підстрижене дерево: побілений стовбур, товсті обрубки з пучками молодих гілок (Мазепи, Січових Стрільців) */
function pollard(seed: number) {
  let s = seed; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const p: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0), stick = (a: THREE.Vector3, d: THREE.Vector3, l: number, r0: number, r1: number, n: number, c: number[], k = 1) => { const g = n < 4 ? twig(r0, l, p.length) : cyl(r0, r1, l, n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)); p.push(paint(g.translate(a.x, a.y, a.z), c[0], c[1], c[2], k)); };
  const bark = [.06, .05, .043]; stick(new THREE.Vector3(), up, 1.15, .17, .145, 7, [.62, .63, .62], 0); stick(new THREE.Vector3(0, 1.15, 0), up, 1.25, .145, .12, 7, bark);
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + R() * .8, d = new THREE.Vector3(Math.cos(a) * .62, 1, Math.sin(a) * .62).normalize(), l = .75 + R() * .55, o = new THREE.Vector3(0, 2.2 + R() * .2, 0); stick(o, d, l, .1, .075, 5, bark); const e = o.clone().addScaledVector(d, l); p.push(paint(new THREE.IcosahedronGeometry(.13, 0).translate(e.x, e.y, e.z), .06, .05, .043, 1)); for (let j = 0; j < 7; j++) { const b = j / 7 * 6.283 + R(), q = d.clone().multiplyScalar(.7).add(new THREE.Vector3(Math.cos(b) * .75, .5 + R() * .5, Math.sin(b) * .75)).normalize(); stick(e, q, .55 + R() * .5, .02, .006, 3, bark); } }
  return mergeGeometries(p)!;
}
/** куляста крона стометрівки: щільна сітка гілок узимку */
function ballTree() {
  const p: THREE.BufferGeometry[] = [paint(cyl(.09, .07, 2.1, 6), .06, .05, .043, 0)], up = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3(0, 3, 0); for (let i = 0; i < 54; i++) { const y = 1 - (i + .5) / 54 * 1.86, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), o = new THREE.Vector3(0, 2.05, 0).lerp(c, .55), e = c.clone().addScaledVector(d, 1.25), v = e.clone().sub(o), l = v.length(), g = cyl(.024, .008, l, 3); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, v.normalize())); p.push(paint(g.translate(o.x, o.y, o.z), .06, .048, .04, 2)); for (const s of [-.35, .35]) { const t = new THREE.Vector3(-Math.sin(a), .3, Math.cos(a)).multiplyScalar(s).addScaledVector(d, .55).normalize(), h = twig(.011, .6, i); h.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, t)); const q = o.clone().lerp(e, .68); p.push(paint(h.translate(q.x, q.y, q.z), .06, .048, .04, 2)); } }
  return mergeGeometries(p)!;
}
/** старе паркове дерево: високий стовбур, крона вгорі. Трикутників не більше, ніж у вуличного, бо в парку їх сотні */
function parkTree(seed: number) {
  let s = seed; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, p: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0), c: [number, number, number] = [.058, .05, .043], stick = (a: THREE.Vector3, d: THREE.Vector3, l: number, r0: number, r1: number, n: number, k: number) => { const g = n ? cyl(r0, r1, l, n) : twig(r0, l, p.length); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)); p.push(paint(g.translate(a.x, a.y, a.z), ...c, k)); return a.clone().addScaledVector(d, l); };
  let a = new THREE.Vector3(), d = new THREE.Vector3(0, 1, 0), r = .26; const T: [THREE.Vector3, THREE.Vector3][] = []; for (let i = 0; i < 3; i++) { const l = [4.6, 3.6, 3.4][i], b = stick(a, d, l, r, r * [.78, .7, .3][i], i ? 4 : 6, i); T.push([a, b]); a = b; r *= [.78, .7, .3][i]; d = new THREE.Vector3((R() - .5) * .3, 1, (R() - .5) * .3).normalize(); }
  for (let i = 0; i < 10; i++) { const t = i / 10, [q, e] = T[t < .45 ? 1 : 2], o = q.clone().lerp(e, t < .45 ? .1 + t * 1.9 : (t - .45) * 1.7), g = i * 2.4 + R(), v = new THREE.Vector3(Math.cos(g), .75 + t * .8 + R() * .3, Math.sin(g)).normalize(), l = 3.5 * (1 - t * .55) * (.8 + R() * .4), m = stick(o, v, l, .075 * (1 - t * .5), .02, 3, 2); for (let j = 0; j < 4; j++) { const h = R() * 6.28, w = v.clone().multiplyScalar(.9).add(new THREE.Vector3(Math.cos(h) * .7, .35, Math.sin(h) * .7)).normalize(), n = o.clone().lerp(m, .35 + j * .19); const z = stick(n, w, 1.35 - j * .1, .026, 0, 0, 3); for (let y = 0; y < 2; y++) { const f = R() * 6.28; stick(n.clone().lerp(z, .35 + y * .3), w.clone().add(new THREE.Vector3(Math.cos(f) * .8, .2, Math.sin(f) * .8)).normalize(), .75, .016, 0, 0, 3); } } }
  return mergeGeometries(p)!;
}
/** сосна: рудий голий стовбур, пласкі зелені «хмари» вгорі */
function pine() {
  const p = [paint(cyl(.21, .15, 5.6, 6), .06, .045, .038), paint(cyl(.15, .06, 5.6, 5).translate(0, 5.6, 0), .16, .078, .042)]; for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 7.2 + i * .5 + (i % 3) * .22, r = [1.0, 1.35, 1.2, 1.5, 1.15, 1.35, 1.05, 1.0, .8][i], o = i === 8 ? 0 : 1.35 - i * .12, g = new THREE.IcosahedronGeometry(r, 0).rotateX(i * 1.3).rotateZ(i * .7).scale(1.12, .66, 1.12).translate(Math.cos(a) * o, y, Math.sin(a) * o); p.push(paint(g, .024, .056, .036, 9)); if (o) { const v = new THREE.Vector3(Math.cos(a), .35, Math.sin(a)).normalize(); p.push(paint(twig(.05, o * 1.1, i).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)).translate(0, y - .5, 0), .12, .06, .035)); } }
  return mergeGeometries(p)!;
}
/** колоноподібна туя та стрижений кущ-куля */
const thuja = () => paint(new THREE.LatheGeometry([[.26, .08], [.42, .7], [.41, 1.7], [.26, 2.7], [.01, 3.5]].map(([r, y]) => new THREE.Vector2(r, y)), 7), .022, .058, .034, 9), shrub = () => paint(new THREE.SphereGeometry(.6, 8, 5).scale(1, .86, 1).translate(0, .46, 0), .026, .056, .03, 9);
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const lampModern = () => mergeGeometries([paint(cyl(.09, .055, 7.6, 7), .06, .065, .075), paint(new THREE.CylinderGeometry(.04, .04, 1.7, 5).rotateX(Math.PI / 2 - .12).translate(0, 7.65, .8), .06, .065, .075), paint(box(.26, .09, .62, 0, 7.75, 1.7), .05, .055, .06), paint(box(.2, .03, .5, 0, 7.69, 1.7), 1, .6, .26, 5), paint(box(.28, .05, .64, 0, 7.82, 1.7), .7, .76, .9)])!;
const lampRetro = () => mergeGeometries([paint(cyl(.13, .08, .8, 8), .02, .025, .03), paint(cyl(.06, .045, 3.7, 8).translate(0, .7, 0), .02, .025, .03), paint(new THREE.CylinderGeometry(.2, .13, .5, 6).translate(0, 4.65, 0), 1, .58, .24, 5), paint(new THREE.ConeGeometry(.3, .28, 6).translate(0, 5.03, 0), .02, .025, .03), paint(new THREE.ConeGeometry(.24, .12, 6).translate(0, 5.17, 0), .7, .76, .9), paint(new THREE.TorusGeometry(.1, .018, 4, 10).translate(0, 4.33, 0), .02, .025, .03)])!;
/** парний бронзовий ліхтар стометрівки */
const lampTwin = () => { const c: [number, number, number] = [.075, .055, .022], q = [paint(cyl(.2, .14, .55, 6), ...c), paint(cyl(.075, .05, 4.3, 6).translate(0, .5, 0), ...c), paint(new THREE.TorusGeometry(.085, .03, 3, 7).rotateX(Math.PI / 2).translate(0, 1.5, 0), ...c), paint(new THREE.SphereGeometry(.09, 6, 4).translate(0, 5.05, 0), .5, .36, .1)]; for (const s of [-1, 1]) { q.push(paint(new THREE.TorusGeometry(.36, .024, 3, 9, Math.PI).translate(s * .36, 4.62, 0), ...c), paint(new THREE.TorusGeometry(.13, .016, 3, 7).translate(s * .2, 4.45, 0), ...c), paint(new THREE.ConeGeometry(.2, .22, 6, 1, true).translate(s * .72, 4.5, 0), ...c), paint(new THREE.SphereGeometry(.12, 6, 4).translate(s * .72, 4.36, 0), 1, .62, .28, 5), paint(new THREE.ConeGeometry(.13, .06, 5, 1, true).translate(s * .72, 4.64, 0), .7, .76, .9)); } return mergeGeometries(q)!; };
/** парковий ліхтар: темна стійка і дві білі кулі */
const lampGlobe = () => { const c: [number, number, number] = [.022, .026, .03], q = [paint(cyl(.13, .08, .7, 7), ...c), paint(cyl(.055, .04, 3.6, 6).translate(0, .6, 0), ...c), paint(new THREE.CylinderGeometry(.025, .025, .96, 4, 1, true).rotateZ(Math.PI / 2).translate(0, 4.05, 0), ...c), paint(new THREE.ConeGeometry(.06, .3, 5).translate(0, 4.32, 0), ...c)]; for (const s of [-1, 1]) q.push(paint(new THREE.SphereGeometry(.19, 8, 6).translate(s * .46, 4.27, 0), 1, .82, .6, 5), paint(new THREE.CylinderGeometry(.08, .05, .1, 6).translate(s * .46, 4.08, 0), ...c), paint(new THREE.ConeGeometry(.12, .06, 6, 1, true).translate(s * .46, 4.47, 0), .7, .76, .9)); return mergeGeometries(q)!; };
/** ті самі ліхтарі здалеку: стовп і світна пляма */
const farLamps = () => { const c: [number, number, number] = [.05, .045, .035], P = (h: number, r: number) => paint(cyl(r * 1.5, r, h, 3), ...c), o = (x: number, y: number, s: number) => paint(new THREE.OctahedronGeometry(s).translate(x, y, 0), 1, .66, .32, 5); return [lampModern(), mergeGeometries([P(4.6, .06), o(0, 4.65, .24)])!, mergeGeometries([P(4.9, .06), paint(box(1.44, .05, .05, 0, 4.72, 0), ...c), o(-.72, 4.38, .16), o(.72, 4.38, .16)])!, mergeGeometries([P(4.2, .06), paint(box(.96, .05, .05, 0, 4.05, 0), ...c), o(-.46, 4.27, .23), o(.46, 4.27, .23)])!]; };
/** секція низького огородження: рамка з труби та прути; колір — колір інстансу */
const fenceSec = () => { const q: THREE.BufferGeometry[] = []; for (const x of [-.96, .96]) q.push(paint(new THREE.CylinderGeometry(.03, .03, .95, 4, 1, true).translate(x, .475, 0), 1, 1, 1)); for (const y of [.93, .22]) q.push(paint(new THREE.CylinderGeometry(.024, .024, 1.92, 4, 1, true).rotateZ(Math.PI / 2).translate(0, y, 0), 1, 1, 1)); for (let i = 0; i < 9; i++) q.push(paint(new THREE.CylinderGeometry(.010, .010, .7, 3, 1, true).translate(-.76 + i * .19, .575, 0), 1, 1, 1)); q.push(paint(box(1.86, .03, .05, 0, .965, 0), .72, .78, .9)); return mergeGeometries(q)!; };
const light = () => { const p = [paint(cyl(.07, .06, 3.4, 6), .05, .055, .06), paint(box(.32, .95, .24, 0, 3.6, 0), .02, .022, .025)]; for (let i = 0; i < 3; i++) for (const s of [1, -1]) p.push(paint(new THREE.CircleGeometry(.1, 12).rotateY(s > 0 ? 0 : Math.PI).translate(0, 3.9 - i * .3, .125 * s), 0, 0, 0, 10 + i)); return mergeGeometries(p)!; };
/** стовп контактної мережі: висота 1, розтягується під потрібну */
const pole = () => mergeGeometries([paint(cyl(.13, .085, 1, 7), .085, .095, .10), paint(cyl(.19, .17, .07, 7), .07, .075, .08), paint(new THREE.CylinderGeometry(.10, .10, .012, 7).translate(0, 1, 0), .7, .76, .9)])!;
export function makeProps() {
  const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide, envMapIntensity: .6 }), {
    key: 'props', vpars: 'attribute float aK; varying float vK; varying float vPh; varying vec3 vIC;', vert: `vK=aK; vPh=0.; vIC=vec3(1.);
      #ifdef USE_INSTANCING
      vPh=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071);
      #endif`,
    fpars: 'varying float vK; varying float vPh; float pR;',
    color: `vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); float k=floor(vK+.5); pR=.88; ${NOCAP}`,
    rough: 'roughnessFactor=pR;',
  });
  const tree = m.clone(); patch(tree, { key: 'tree', vpars: 'attribute float aK; varying float vK;', vert: `vK=aK; { float sw=sin(uTime*1.3+position.y+float(gl_InstanceID))*.012*position.y; transformed.x+=sw; transformed.z+=sw*.6; }`, fpars: 'varying float vK;', color: `{ vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); float s=smoothstep(.15,.65,N0.y+(vn(vWP.xz*3.+vWP.y)-.5)*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.74,.88),s*(vK>8.?.68:.8)*uSn); }` });
  const lamp = m.clone(); patch(lamp, { mains: true, key: 'lamp', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK;', fpars: 'varying float vK;', color: NOCAP, emissive: 'if(vK>4.5&&vK<5.5) totalEmissiveRadiance+=vec3(1.,.56,.22)*9.*uNight;' });
  const sig = m.clone(); patch(sig, { mains: true, key: 'sig', vpars: 'attribute float aK; varying float vK; varying float vPh;', vert: 'vK=aK; vPh=abs(instanceMatrix[0].x)>.707?0.:.5;', fpars: 'varying float vK; varying float vPh;', emissive: `if(vK>9.5){ float t=fract(uTime/24.+vPh)*24.; float on=t<11.?2.:t<13.5?1.:t<22.5?0.:1.; float k=floor(vK-9.5); vec3 c=k<.5?vec3(1.,.06,.03):k<1.5?vec3(1.,.5,.02):vec3(.05,1.,.35); totalEmissiveRadiance+=c*(abs(on-k)<.5?6.:.03); }` });
  // припарковане авто: ті самі моделі, що в трафіку, під шапкою снігу
  const car = patch(new THREE.MeshStandardMaterial({ roughness: .42, metalness: .05, envMapIntensity: .6 }), { key: 'pcar', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK; if(aK<2.5&&normal.y>.55) transformed.y+=.05*smoothstep(.55,.9,normal.y);', fpars: 'varying float vK; float pS;', color: `{ float k=floor(vK+.5); vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); vec3 paint=diffuseColor.rgb; if(k>1.5) diffuseColor.rgb=${CAR_COL}; pS=k<3.5?smoothstep(.28,.72,N0.y+(vn(vWP.xz*3.7)-.5)*.5)*.92*uSn:0.; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.72,.86),pS); if(k<3.5) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.155,.15),smoothstep(.75,.2,vWP.y)*.35*step(vWP.y,2.)*(1.-pS)); }`, rough: 'roughnessFactor=mix(vK>1.5&&vK<2.5?.12:vK>5.5&&vK<6.5?.95:.40,.95,pS);', emissive: `if(pS<.5) ${CAR_GLOSS}` });
  const halo = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uNight: U.uNight, uPO: U.uPO, ...TU },
    vertexShader: `${TERR}uniform vec4 uPO; uniform float uNight; attribute vec4 aP; varying vec2 q; varying float vT; varying float vF; varying vec3 w; uniform float uTime;
      void main(){ vT=aP.w; vec3 c=(modelMatrix*vec4(aP.xyz,1.)).xyz; c.y+=tH(c.xz); vec3 d=c-cameraPosition; float D=length(d); vec3 r=normalize(vec3(-d.z,0.,d.x)); float sz=vT>.5?3.2:5.6; q=position.xy; w=c+r*position.x*sz+vec3(0.,position.y*sz,0.);
      vF=uNight*exp(-D*D*.000013)*smoothstep(2.,9.,D); { float pd=length(c.xz-uPO.xy); if(uPO.w>0.&&pd<uPO.z&&pd>uPO.z*(1.-uPO.w)) vF=0.; } if(aP.w<-.5) vF=0.; vec4 p=viewMatrix*vec4(w-normalize(d)*.4,1.); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `varying vec2 q; varying float vT; varying float vF; varying vec3 w; uniform float uTime; float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){ float r=length(q); float g=.022/(r*r+.012)*smoothstep(1.,.25,r); float cone=vT>.5?0.:smoothstep(.05,-.1,q.y)*smoothstep(1.,.0,abs(q.x)/max(.05,-q.y*.95+.05))*smoothstep(-1.,-.1,q.y)*.13;
      vec3 c=vec3(1.,.52,.2)*(g*.34+cone*.8+.05*smoothstep(1.,0.,r)); gl_FragColor=vec4(c*vF,1.); }`,
  });
  const bulb = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uNight: U.uNight, uPO: U.uPO, ...TU },
    vertexShader: `${TERR}uniform vec4 uPO; uniform float uNight; attribute vec4 aP; varying vec2 q; varying vec3 c; uniform float uTime; void main(){ q=position.xy; vec3 P=(modelMatrix*vec4(aP.xyz,1.)).xyz; P.y+=tH(P.xz); vec4 p=viewMatrix*vec4(P,1.); float D=-p.z; p.xy+=q*(.11+D*.0022); float tw=.62+.38*sin(uTime*2.4+aP.w*2.1); c=(aP.w>19.5?(aP.w>22.5?vec3(.25,.6,1.):aP.w>21.5?vec3(.2,1.,.4):aP.w>20.5?vec3(1.,.15,.1):vec3(1.,.7,.15)):vec3(1.,.6,.24))*3.4*tw*(.12+.88*uNight)*exp(-D*D*.000014); { float pd=length(P.xz-uPO.xy); if(uPO.w>0.&&pd<uPO.z&&pd>uPO.z*(1.-uPO.w)) c*=0.; } gl_Position=projectionMatrix*p; }`,
    fragmentShader: `varying vec2 q; varying vec3 c; void main(){ float r=length(q); gl_FragColor=vec4(c*(smoothstep(.45,.2,r)+.16*smoothstep(1.,.2,r)),1.); }`,
  });
  // дріт тане в тумані так само, як його опора: інакше здалеку видно лише дроти, що висять у повітрі
  const wire = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uFogD: U.uFogD, ...TU },
    vertexShader: `${TERR}varying vec3 w; void main(){ vec4 c=modelMatrix*vec4(position,1.); c.y+=tH(c.xz); w=c.xyz; gl_Position=projectionMatrix*viewMatrix*c; }`,
    fragmentShader: 'uniform float uFogD; varying vec3 w; void main(){ float d=distance(w,cameraPosition); gl_FragColor=vec4(.0015,.0018,.003,exp(-uFogD*uFogD*d*d)); }' });
  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  return { /** 9 і далі — види ялинок */ trees: [bareTree(11), bareTree(77771), thuja(), pollard(4021), ballTree(), parkTree(5), pine(), thuja(), shrub(), ...KINDS.map(spruceGeometry)], lamps: [lampModern(), lampRetro(), lampTwin(), lampGlobe()], fence: fenceSec(), sig: light(), farLamps: farLamps(), farCars: farParked(), pole: pole(), parked: makeParked(), quad, mat: { tree, spruce: spruceMaterial('spruce', '{ float sw=sin(uTime*1.1+position.y*.6+float(gl_InstanceID))*.010*position.y; transformed.x+=sw; transformed.z+=sw*.6; }'), lamp, fence: m, pole: m, sig, car, halo, bulb, wire } };
}
export type Props = ReturnType<typeof makeProps>;
export function billboards(p: Props, data: Float32Array, mat: THREE.Material) {
  const g = new THREE.InstancedBufferGeometry(); g.index = p.quad.index; g.setAttribute('position', p.quad.attributes.position); g.setAttribute('aP', new THREE.InstancedBufferAttribute(data, 4)); g.instanceCount = data.length / 4;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < data.length; i += 4) { x0 = Math.min(x0, data[i]); x1 = Math.max(x1, data[i]); z0 = Math.min(z0, data[i + 2]); z1 = Math.max(z1, data[i + 2]); }
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 6, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0) / 2 + 34); const m = new THREE.Mesh(g, mat); m.renderOrder = 5; return m;
}
