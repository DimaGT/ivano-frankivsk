// Головна ялинка міста біля Ратуші
import * as THREE from 'three';
import { billboards, spruce, type Props } from '../map/props';
export function christmasTree(P: Props, x: number, z: number) {
  const g = new THREE.Group(); g.position.set(x, 0, z); const t = new THREE.Mesh(spruce(), P.mat.tree); t.scale.set(2.1, 2.1, 2.1); t.castShadow = true; g.add(t); const d: number[] = [];
  for (let i = 0; i < 420; i++) { const k = i / 420, y = 2.2 + k * 14.2, r = 4.6 * (1 - k) + .2, a = i * .47; d.push(Math.cos(a) * r, y, Math.sin(a) * r, 20 + (i % 4)); } for (let i = 0; i < 26; i++) d.push(0, 17.1 + Math.sin(i) * .4, 0, 5);
  const b = billboards(P, new Float32Array(d), P.mat.bulb); b.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 9, 0), 34); g.add(b); return g;
}
