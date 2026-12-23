// Світні мітки на дорозі: кільце, у яке треба заїхати, і стовп світла, щоб його було видно з сусідньої вулиці. Усі мітки — один виклик малювання.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrain, U } from '../scene/shared';

export interface Beacon { x: number; z: number; y?: number; r?: number; /** висота стовпа світла, 0 — лише кільце */ tall?: number; c: [number, number, number] }
const MAX = 48;

export class Beacons {
  mesh: THREE.InstancedMesh; private m = new THREE.Matrix4(); private c = new THREE.Color();
  constructor() {
    const kind = (g: THREE.BufferGeometry, k: number) => { g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1)); return g; };
    const ring = kind(new THREE.CylinderGeometry(1, 1, 2.4, 48, 1, true).translate(0, 1.2, 0), 0), disc = kind(new THREE.RingGeometry(.86, 1, 48, 1).rotateX(-Math.PI / 2).translate(0, .02, 0), 1), beam = kind(new THREE.CylinderGeometry(.13, .13, 1, 14, 1, true).translate(0, .5, 0), 2);
    const mat = terrain(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uNight: U.uNight },
      vertexShader: 'attribute float aT; attribute float aH; varying vec2 q; varying vec3 c; varying float t; varying float vd; void main(){ q=uv; c=instanceColor; t=aT; vec3 p=position; if(aT>1.5) p.y*=aH; else p.y=p.y; vec4 w=modelMatrix*instanceMatrix*vec4(p,1.); w.y+=tH(w.xz); vd=distance(w.xz,cameraPosition.xz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uTime,uNight; varying vec2 q; varying vec3 c; varying float t; varying float vd;
        void main(){ float y=clamp(q.y,0.,1.),a; if(t<.5) a=pow(1.-y,2.)*(.5+.6*smoothstep(.55,.45,abs(fract(q.x*24.+uTime*.4)-.5)*2.))+smoothstep(.05,.0,y)*1.4; else if(t<1.5) a=.8; else a=pow(1.-y,1.4)*.42*smoothstep(6.,26.,vd);
        gl_FragColor=vec4(c*a*(1.+.7*(1.-uNight)),1.); }`,
    }));
    const g = mergeGeometries([ring, disc, beam])!; g.setAttribute('aH', new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1));
    this.mesh = new THREE.InstancedMesh(g, mat, MAX); this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 5; this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); (g.attributes.aH as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
  }
  render(list: Beacon[], cam: THREE.Vector3) {
    let n = 0; const h = this.mesh.geometry.attributes.aH as THREE.InstancedBufferAttribute;
    for (const b of list) {
      if (n >= MAX || Math.hypot(b.x - cam.x, b.z - cam.z) > 420) continue; const r = b.r ?? 6;
      this.m.makeScale(r, 1, r); this.m.setPosition(b.x, (b.y || 0) + .06, b.z); this.mesh.setMatrixAt(n, this.m); this.mesh.setColorAt(n, this.c.setRGB(...b.c)); h.setX(n++, b.tall ?? 26);
    }
    this.mesh.count = n; this.mesh.visible = n > 0; if (!n) return; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; h.needsUpdate = true;
  }
}
