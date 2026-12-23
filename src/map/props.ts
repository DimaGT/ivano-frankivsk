// Інстансовані об'єкти: дерева, ліхтарі, світлофори, засніжені припарковані авто.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, terrain, TERR, TU, U } from '../scene/shared';

const paint = (g: THREE.BufferGeometry, r: number, gr: number, b: number, k = 0) => { if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count, c = new Float32Array(n * 3), a = new Float32Array(n); for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = gr; c[i * 3 + 2] = b; a[i] = k; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aK', new THREE.BufferAttribute(a, 1)); g.deleteAttribute('uv'); return g; };
const cyl = (r0: number, r1: number, h: number, s: number) => new THREE.CylinderGeometry(r1, r0, h, s, 1, true).translate(0, h / 2, 0);

function bareTree(seed: number) {
  let s = seed; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const parts: THREE.BufferGeometry[] = [];
  const br = (p: THREE.Vector3, d: THREE.Vector3, len: number, r: number, lvl: number) => {
    const g = cyl(r, r * .62, len, lvl === 0 ? 6 : 3); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); g.translate(p.x, p.y, p.z); parts.push(paint(g, .055, .045, .04, lvl));
    if (lvl >= 3) return; const e = p.clone().addScaledVector(d, len), n = lvl === 0 ? 5 : lvl === 1 ? 4 : 4;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R() * 1.2, t = lvl === 0 ? .55 + R() * .45 : .4 + R() * .6, sp = .55 + R() * .5; const u = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); const nd = d.clone().addScaledVector(u, sp).add(new THREE.Vector3(0, .22, 0)).normalize(); br(p.clone().lerp(e, t), nd, len * (.52 + R() * .2), r * .5, lvl + 1); }
  };
  br(new THREE.Vector3(), new THREE.Vector3(R() * .06, 1, R() * .06).normalize(), 3.1, .17, 0); return mergeGeometries(parts)!;
}
export function spruce() {
  const p = [paint(cyl(.16, .1, 1.2, 6), .06, .045, .035)]; for (let i = 0; i < 6; i++) { const r = 2.1 * (1 - i / 6.6), g = new THREE.ConeGeometry(r, 1.9, 9, 1, true); const a = g.attributes.position as THREE.BufferAttribute; for (let k = 0; k < a.count; k++) if (a.getY(k) < 0) { const q = k % 2 ? 1.12 : .8; a.setX(k, a.getX(k) * q); a.setZ(k, a.getZ(k) * q); } g.computeVertexNormals(); p.push(paint(g.rotateY(i).translate(0, 1.5 + i * 1.05, 0), .025, .06, .045, 9)); }
  return mergeGeometries(p)!;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const lampModern = () => mergeGeometries([paint(cyl(.09, .055, 7.6, 7), .06, .065, .075), paint(new THREE.CylinderGeometry(.04, .04, 1.7, 5).rotateX(Math.PI / 2 - .12).translate(0, 7.65, .8), .06, .065, .075), paint(box(.26, .09, .62, 0, 7.75, 1.7), .05, .055, .06), paint(box(.2, .03, .5, 0, 7.69, 1.7), 1, .6, .26, 5), paint(box(.28, .05, .64, 0, 7.82, 1.7), .7, .76, .9)])!;
const lampRetro = () => mergeGeometries([paint(cyl(.13, .08, .8, 8), .02, .025, .03), paint(cyl(.06, .045, 3.7, 8).translate(0, .7, 0), .02, .025, .03), paint(new THREE.CylinderGeometry(.2, .13, .5, 6).translate(0, 4.65, 0), 1, .58, .24, 5), paint(new THREE.ConeGeometry(.3, .28, 6).translate(0, 5.03, 0), .02, .025, .03), paint(new THREE.ConeGeometry(.24, .12, 6).translate(0, 5.17, 0), .7, .76, .9), paint(new THREE.TorusGeometry(.1, .018, 4, 10).translate(0, 4.33, 0), .02, .025, .03)])!;
const light = () => { const p = [paint(cyl(.07, .06, 3.4, 6), .05, .055, .06), paint(box(.32, .95, .24, 0, 3.6, 0), .02, .022, .025)]; for (let i = 0; i < 3; i++) for (const s of [1, -1]) p.push(paint(new THREE.CircleGeometry(.1, 12).rotateY(s > 0 ? 0 : Math.PI).translate(0, 3.9 - i * .3, .125 * s), 0, 0, 0, 10 + i)); return mergeGeometries(p)!; };
function parked() { // низькополігональний хетчбек під снігом; aK=1 — кузов (колір інстансу)
  const sec = [[-2.05, .78, .52, .98], [-1.95, .84, .3, 1.02], [-1.1, .88, .3, 1.02], [.9, .88, .3, .98], [1.9, .82, .3, .78], [2.08, .7, .48, .7]], p: THREE.BufferGeometry[] = [];
  const loft = (s: number[][], c: number[], k: number) => { const v: number[] = [], q = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i + 1 < s.length; i++) { const [z, w, y0, y1] = s[i], [Z, W, Y0, Y1] = s[i + 1]; q([-w, y1, z], [-W, Y1, Z], [W, Y1, Z], [w, y1, z]); q([w, y0, z], [w, y1, z], [W, Y1, Z], [W, Y0, Z]); q([-W, Y0, Z], [-W, Y1, Z], [-w, y1, z], [-w, y0, z]); } for (const [i, sg] of [[0, 1], [s.length - 1, -1]]) { const [z, w, y0, y1] = s[i], a = [-w, y0, z], b = [-w, y1, z], c = [w, y1, z], d = [w, y0, z]; sg > 0 ? q(a, b, c, d) : q(d, c, b, a); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); p.push(paint(g, c[0], c[1], c[2], k)); };
  loft(sec, [1, 1, 1], 1); loft([[-1.85, .7, .98, 1.0], [-1.35, .66, .98, 1.44], [.05, .66, .98, 1.46], [.95, .74, .95, .98]], [.012, .015, .022], 2);
  loft([[-1.42, .66, 1.42, 1.5], [-1.2, .67, 1.42, 1.58], [-.1, .66, 1.44, 1.58], [.12, .6, 1.42, 1.5]], [.78, .83, .95], 3); loft([[1.0, .74, .95, 1.03], [1.2, .78, .9, 1.04], [1.85, .7, .75, .88], [1.98, .6, .7, .78]], [.78, .83, .95], 3);
  for (const x of [-.82, .82]) for (const z of [-1.3, 1.3]) p.push(paint(new THREE.CylinderGeometry(.31, .31, .2, 12).rotateZ(Math.PI / 2).translate(x, .31, z), .012, .012, .014, 2));
  for (const x of [-.62, .62]) { p.push(paint(box(.3, .14, .04, x, .8, -2.05), .25, .01, .01, 2)); p.push(paint(box(.32, .14, .04, x, .66, 2.06), .25, .27, .3, 2)); }
  return mergeGeometries(p)!;
}
export function makeProps() {
  const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide, envMapIntensity: .6 }), {
    key: 'props', vpars: 'attribute float aK; varying float vK; varying float vPh; varying vec3 vIC;', vert: `vK=aK; vPh=0.; vIC=vec3(1.);
      #ifdef USE_INSTANCING
      vPh=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071);
      #endif`,
    fpars: 'varying float vK; varying float vPh; float pR;',
    color: `vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); float k=floor(vK+.5); pR=.88;`,
    rough: 'roughnessFactor=pR;',
  });
  const tree = m.clone(); patch(tree, { key: 'tree', vpars: 'attribute float aK; varying float vK;', vert: `vK=aK; { float sw=sin(uTime*1.3+position.y+float(gl_InstanceID))*.012*position.y; transformed.x+=sw; transformed.z+=sw*.6; }`, fpars: 'varying float vK;', color: `{ vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); float s=smoothstep(.15,.65,N0.y+(vn(vWP.xz*3.+vWP.y)-.5)*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.74,.88),s*(vK>8.?.68:.8)); }` });
  const lamp = m.clone(); patch(lamp, { key: 'lamp', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK;', fpars: 'varying float vK;', emissive: 'if(vK>4.5&&vK<5.5) totalEmissiveRadiance+=vec3(1.,.56,.22)*9.*uNight;' });
  const sig = m.clone(); patch(sig, { key: 'sig', vpars: 'attribute float aK; varying float vK; varying float vPh;', vert: 'vK=aK; vPh=abs(instanceMatrix[0].x)>.707?0.:.5;', fpars: 'varying float vK; varying float vPh;', emissive: `if(vK>9.5){ float t=fract(uTime/24.+vPh)*24.; float on=t<11.?2.:t<13.5?1.:t<22.5?0.:1.; float k=floor(vK-9.5); vec3 c=k<.5?vec3(1.,.06,.03):k<1.5?vec3(1.,.5,.02):vec3(.05,1.,.35); totalEmissiveRadiance+=c*(abs(on-k)<.5?6.:.03); }` });
  const car = m.clone(); (car as any).roughness = .45; patch(car, { key: 'pcar', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK;', fpars: 'varying float vK;', color: `{ float k=floor(vK+.5); vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); if(k>1.5){ diffuseColor.rgb=pow(vColor.rgb/max(vColor.rgb,vec3(1e-3))*1.,vec3(1.)); diffuseColor.rgb=k>2.5?vec3(.66,.72,.86):vec3(.015,.017,.022); } else diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.72,.86),smoothstep(.3,.75,N0.y+vn(vWP.xz*4.)*.35)*.85); }`, rough: 'roughnessFactor=vK>2.5?.95:.35;' });
  const halo = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uNight: U.uNight, ...TU },
    vertexShader: `${TERR}uniform float uNight; attribute vec4 aP; varying vec2 q; varying float vT; varying float vF; varying vec3 w; uniform float uTime;
      void main(){ vT=aP.w; vec3 c=(modelMatrix*vec4(aP.xyz,1.)).xyz; c.y+=tH(c.xz); vec3 d=c-cameraPosition; float D=length(d); vec3 r=normalize(vec3(-d.z,0.,d.x)); float sz=vT>.5?3.2:5.6; q=position.xy; w=c+r*position.x*sz+vec3(0.,position.y*sz,0.);
      vF=uNight*exp(-D*D*.000013)*smoothstep(2.,9.,D); if(aP.w<-.5) vF=0.; vec4 p=viewMatrix*vec4(w-normalize(d)*.4,1.); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `varying vec2 q; varying float vT; varying float vF; varying vec3 w; uniform float uTime; float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){ float r=length(q); float g=.022/(r*r+.012)*smoothstep(1.,.25,r); float cone=vT>.5?0.:smoothstep(.05,-.1,q.y)*smoothstep(1.,.0,abs(q.x)/max(.05,-q.y*.95+.05))*smoothstep(-1.,-.1,q.y)*.13;
      vec3 c=vec3(1.,.52,.2)*(g*.34+cone*.8+.05*smoothstep(1.,0.,r)); gl_FragColor=vec4(c*vF,1.); }`,
  });
  const bulb = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uNight: U.uNight, ...TU },
    vertexShader: `${TERR}uniform float uNight; attribute vec4 aP; varying vec2 q; varying vec3 c; uniform float uTime; void main(){ q=position.xy; vec3 P=(modelMatrix*vec4(aP.xyz,1.)).xyz; P.y+=tH(P.xz); vec4 p=viewMatrix*vec4(P,1.); float D=-p.z; p.xy+=q*(.11+D*.0022); float tw=.62+.38*sin(uTime*2.4+aP.w*2.1); c=(aP.w>19.5?(aP.w>22.5?vec3(.25,.6,1.):aP.w>21.5?vec3(.2,1.,.4):aP.w>20.5?vec3(1.,.15,.1):vec3(1.,.7,.15)):vec3(1.,.6,.24))*3.4*tw*(.12+.88*uNight)*exp(-D*D*.000014); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `varying vec2 q; varying vec3 c; void main(){ float r=length(q); gl_FragColor=vec4(c*(smoothstep(.45,.2,r)+.16*smoothstep(1.,.2,r)),1.); }`,
  });
  const wire = terrain(new THREE.LineBasicMaterial({ color: 0x05060a, fog: false }));
  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  return { trees: [bareTree(11), bareTree(77771), spruce()], lamps: [lampModern(), lampRetro()], sig: light(), parked: parked(), quad, mat: { tree, lamp, sig, car, halo, bulb, wire } };
}
export type Props = ReturnType<typeof makeProps>;
export function billboards(p: Props, data: Float32Array, mat: THREE.Material) {
  const g = new THREE.InstancedBufferGeometry(); g.index = p.quad.index; g.setAttribute('position', p.quad.attributes.position); g.setAttribute('aP', new THREE.InstancedBufferAttribute(data, 4)); g.instanceCount = data.length / 4;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < data.length; i += 4) { x0 = Math.min(x0, data[i]); x1 = Math.max(x1, data[i]); z0 = Math.min(z0, data[i + 2]); z1 = Math.max(z1, data[i + 2]); }
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 6, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0) / 2 + 34); const m = new THREE.Mesh(g, mat); m.renderOrder = 5; return m;
}
