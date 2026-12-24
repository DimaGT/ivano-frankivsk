// Сніг, що влучає в «об'єктив», коли авто летить полем: грудка прилипає, за секунду стає краплею, крапля сповзає й висихає. Малює останній прохід кадру (Post.ts), тут лише коли й куди.
import type * as THREE from 'three';
import type { Car } from '../car/Car';
import type { Spray } from './TireTrails';
import { U } from '../scene/shared';

export class Lens {
  private i = 0; private next = 1; private q: { t: number; n: number }[] = []; private last = -99;
  constructor(private spray: Spray, private sound: (k: number) => void) { }
  /** u — дані останнього проходу; on — вид ззовні, гра йде */
  update(dt: number, car: Car, cam: THREE.Camera, u: Record<string, { value: any }>, on: boolean, few: boolean) {
    const T = U.uTime.value, p = car.phys, V = p.speed; if (T < this.last - 4) for (const s of u.uLn.value) s.z = -99; u.uLnK.value = on && T - this.last < 3.5 ? 1 : 0; if (!on) { this.q.length = 0; return; }
    const N = Math.min(1, U.uNight.value); u.uLnC.value.setRGB(.95 - .78 * N, 1.0 - .80 * N, 1.12 - .84 * N);
    for (let k = this.q.length - 1; k >= 0; k--) { const e = this.q[k]; if ((e.t -= dt) > 0) continue; this.q.splice(k, 1); for (let j = 0; j < e.n; j++) this.hit(u, j ? .008 + Math.random() * .020 : .026 + Math.random() * .045); this.sound(.25 + .12 * e.n); }
    const w = (car.surfs[2].kind === 1 ? 1 : 0) + (car.surfs[3].kind === 1 ? 1 : 0); if (!w || V < 6 || U.uSn.value < .3) return; this.next -= dt * w * .5 * Math.min(1.6, V / 15) * (.35 + Math.min(1.6, p.rearSlide / 6)); if (this.next > 0) return;
    this.next = .5 + Math.random() * 1.5; const n = Math.random() < .16 ? 5 : 1 + (Math.random() * 3 | 0); const c = cam.position; this.spray.toward(car, c.x, c.y, c.z, few ? 2 : 3 + n * 2); this.q.push({ t: .30, n });
  }
  /** влучання: здебільшого нижня половина й краї, щоб не закривати авто */
  private hit(u: Record<string, { value: any }>, s: number) { let x = 0, y = 0; for (let k = 0; k < 6; k++) { x = .04 + Math.random() * .92; y = .06 + Math.random() * .86; if (Math.hypot((x - .5) * 1.5, y - .45) > .30) break; } this.last = U.uTime.value; u.uLn.value[this.i].set(x, y, this.last, s); this.i = (this.i + 1) % 9; }
}
