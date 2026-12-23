// Місто пласке (y=0) — тож мокрий асфальт отримує чесне планарне відбиття.
import * as THREE from 'three';
import { U } from './shared';
const BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), UP = new THREE.Matrix4(), FLIP = new THREE.Matrix4().makeScale(1, -1, 1);
export class Reflection {
  rt: THREE.WebGLRenderTarget; cam = new THREE.PerspectiveCamera(); scale = 0.5;
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cam.matrixAutoUpdate = false; this.cam.layers.set(0); U.uRefl.value = this.rt.texture;
  }
  size(w: number, h: number) { this.rt.setSize(Math.max(4, w * this.scale | 0), Math.max(4, h * this.scale | 0)); }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, y = 0) {
    if (!U.uReflOn.value) return;
    const c = this.cam; c.matrix.copy(cam.matrixWorld).premultiply(UP.makeScale(1, -1, 1).setPosition(0, 2 * y, 0)).multiply(FLIP); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(true);
    U.uReflM.value.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const on = U.uReflOn.value; r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); r.setRenderTarget(null); U.uReflOn.value = on;
  }
}
