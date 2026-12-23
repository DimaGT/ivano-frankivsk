// Рельєф: сітка висот (Copernicus DEM, tools/terrain.mjs). Уся логіка гри лишається «пласкою» (y — висота над землею),
// а справжню висоту додає вершинний шейдер (tH у shared.ts) і камера. На CPU рельєф потрібен лише фізиці та камері.
import * as THREE from 'three';
import { U } from '../scene/shared';
import { H, setHeights, type Terrain } from './heights';
export { H, type Terrain };
export function setTerrain(t: Terrain) {
  setHeights(t); const d = new Float32Array(t.h.length); for (let i = 0; i < d.length; i++) d[i] = t.h[i] / 100;
  const x = new THREE.DataTexture(d, t.n, t.n, THREE.RedFormat, THREE.FloatType); x.minFilter = x.magFilter = THREE.NearestFilter; x.needsUpdate = true; U.uTer.value = x; U.uTerO.value.set(t.x0, t.z0, 1 / t.c, t.n);
}
/** ухил (dH/dx, dH/dz), згладжений на базі авто */
export const slope = (x: number, z: number, o = { x: 0, z: 0 }) => { const e = 7; o.x = (H(x + e, z) - H(x - e, z)) / (2 * e); o.z = (H(x, z + e) - H(x, z - e)) / (2 * e); return o; };
const f = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(), m = new THREE.Matrix4();
/** переносить «пласку» камеру на рельєф: висота + нахил погляду (tilt: наскільки нахиляти горизонт разом із дорогою) */
export function liftCamera(cam: THREE.Camera, tilt: number) {
  const p = cam.position, h0 = H(p.x, p.z), L = 7; f.set(0, 0, -1).applyQuaternion(cam.quaternion); r.set(1, 0, 0).applyQuaternion(cam.quaternion);
  const d = Math.hypot(f.x, f.z), k = d > 1e-3 ? (H(p.x + f.x / d * L, p.z + f.z / d * L) - h0) / L * d : 0; f.y += k; f.normalize(); r.y += tilt * (H(p.x + r.x * 3, p.z + r.z * 3) - H(p.x - r.x * 3, p.z - r.z * 3)) / 6;
  r.addScaledVector(f, -r.dot(f)).normalize(); u.crossVectors(r, f); m.makeBasis(r, u, f.negate()); cam.quaternion.setFromRotationMatrix(m); p.y += h0 - U.uTerB.value;
}
