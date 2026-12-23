// Власна модель авто: плоске тверде тіло + дві осі з комбінованим ковзанням (коло тертя),
// S55 + 7-ст. коробка, перерозподіл ваги і поверх цього — м'які дрифт-асисти.
// Осі: heading ψ, вперед = (sinψ, cosψ) у площині XZ, вліво = (cosψ, −sinψ). Поворот вліво — додатний.

export interface Input { throttle: number; brake: number; steer: number; handbrake: boolean }
export interface Surface { mu: number; drag: number; kind: number } // kind: 0 асфальт, 1 сніг, 2 лід, 3 бруківка/тротуар
export interface Obstacles { segs: ArrayLike<number>; nSeg: number; circles: { x: number; z: number; r: number; hit?: (speed: number, vx: number, vz: number) => boolean; /** рухоме тіло: маса, швидкість і відповідь на удар */ m?: number; vx?: number; vz?: number; push?: (nx: number, nz: number, j: number, px: number, pz: number, pen: number) => void }[] }

export const params = {
  mass: 1620, iz: 2750, a: 1.36, b: 1.45, cg: 0.5, R: 0.345,
  frontGrip: 1.26, rearGrip: 1.12,
  driftThreshold: 11,     // градуси slip angle для входу в дрифт
  driftAssist: 0.55,      // 0–1, утримання кута
  counterSteer: 0.95,     // 0–1, автоматичне контркермо
  gripRecovery: 0.55,     // с, плавний вихід із заносу
  keepSpeed: 5200,        // Н, компенсація втрати швидкості боком
  power: 1.0,
};

const GEARS = [4.4, 2.75, 1.9, 1.42, 1.12, 0.92, 0.75], FINAL = 3.46, REV = 4.2;
const IDLE = 900, REDLINE = 7300;
const G = 9.81;
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;
const torque = (rpm: number) => rpm < 1900 ? 300 + 250 * clamp((rpm - 700) / 1200, 0, 1) : rpm < 5500 ? 560 : rpm < REDLINE ? 560 - 130 * (rpm - 5500) / 1800 : 0;

export class DriftPhysics {
  x = 0; z = 0; heading = 0; vx = 0; vz = 0; r = 0;
  steer = 0; wheelW = 0; frontW = 0; rpm = IDLE; gear = 1; shiftT = 0; reverse = false;
  slip = 0; drift = 0; drifting = false; speed = 0; u = 0; v = 0;
  ax = 0; ay = 0; rearSlide = 0; frontSlide = 0; load = 0; throttle = 0; boost = 0;
  impact = 0; impactX = 0; impactZ = 0; justShifted = 0;
  /** газ + гальмо на місці: перед тримають гальма, зад буксує */
  burnout = false;
  private path = 0;

  reset(x: number, z: number, h: number) {
    this.x = x; this.z = z; this.heading = h; this.vx = this.vz = this.r = 0;
    this.steer = this.wheelW = this.frontW = 0; this.gear = 1; this.drift = 0; this.slip = 0; this.path = 0; this.reverse = false; this.burnout = false; this.ax = this.ay = 0;
  }

  /** один фіксований крок 1/60 с */
  step(inp: Input, sf: Surface, sr: Surface, obs: Obstacles | null) {
    const DT = 1 / 60, N = 8, dt = DT / N;
    this.impact = 0; this.justShifted = 0;
    // напрямок: S на місці -> задня, W -> вперед
    let thr = inp.throttle, brk = inp.brake;
    if (this.u < 1.2 && this.speed < 2.5 && brk > 0.1 && thr < 0.1) this.reverse = true;
    if (thr > 0.1 && this.u > -1.5) this.reverse = false;
    if (this.reverse) { const t = thr; thr = brk; brk = t; }
    this.burnout = !this.reverse && !inp.handbrake && thr > 0.5 && brk > 0.3 && (this.burnout ? this.speed < 16 : this.speed < 15 && this.drift < 0.3);
    this.throttle += (thr - this.throttle) * 0.35;
    this.boost += ((thr > 0.5 && this.rpm > 2200 ? 1 : 0) - this.boost) * (thr > 0.5 ? 0.06 : 0.25);
    this.gearbox(thr, DT);
    for (let i = 0; i < N; i++) { this.sub(dt, this.throttle, brk, inp, sf, sr); if (obs && (i & 1)) this.collide(obs); }
    this.speed = Math.hypot(this.vx, this.vz);
  }

  private gearbox(thr: number, dt: number) {
    if (this.shiftT > 0) this.shiftT -= dt;
    const slipW = Math.abs(this.wheelW) * params.R, ground = this.speed;
    // у заносі колеса буксують — орієнтуємось переважно на реальну швидкість
    const ref = ground + (slipW - ground) * (this.drift > 0.4 ? 0.35 : 0.75);
    const rpmAt = (g: number) => ref / params.R * GEARS[g - 1] * FINAL * 9.549;
    if (this.reverse) { this.gear = 1; return; }
    if (this.burnout) { if (this.gear > 2) this.gear = 2; else if (this.gear === 1 && this.rpm > 6800 && this.shiftT <= 0) { this.gear = 2; this.shiftT = 0.22; this.justShifted = 1; } return; }
    if (this.shiftT <= 0) {
      if (this.gear < 7 && rpmAt(this.gear) > (thr > 0.6 ? 6700 : 3600)) { this.gear++; this.shiftT = 0.22; this.justShifted = 1; }
      else if (this.gear > 1 && rpmAt(this.gear - 1) < (thr > 0.6 ? 5000 : 2300)) { this.gear--; this.shiftT = 0.2; this.justShifted = -1; }
    }
  }

  private sub(dt: number, thr: number, brk: number, inp: Input, sf: Surface, sr: Surface) {
    const P = params, L = P.a + P.b, bo = this.burnout;
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    let u = this.vx * s + this.vz * c, v = this.vx * c - this.vz * s;
    const V = Math.hypot(u, v), au = Math.abs(u), beta0 = V > 2.5 ? Math.atan2(v, au) : 0;

    // --- кермо: ввід + контркермо у бік вектора руху ---
    const maxSteer = 0.6 / (1 + Math.pow(V / 19, 1.5)) + 0.05;
    const fast = clamp((V - 3.5) / 5, 0, 1) * (u > 0 ? 1 : 0);
    const betaF = Math.atan2(v + P.a * this.r, Math.max(u, 2));
    const cs = clamp(betaF, -0.8, 0.8) * P.counterSteer * fast * clamp((Math.abs(betaF) - 0.04) / 0.1, 0, 1);
    const want = clamp(inp.steer * maxSteer * (1 - 0.45 * this.drift) + cs, -0.72, 0.72);
    this.steer += clamp(want - this.steer, -6.5 * dt, 6.5 * dt);
    const del = this.steer;

    // --- навантаження осей ---
    const W = P.mass * G, tr = clamp(P.mass * this.ax * P.cg / L, -W * 0.22, W * 0.22);
    const Fzf = W * P.b / L - tr, Fzr = W * P.a / L + tr;

    // --- двигун -> задня вісь ---
    const ratio = this.reverse ? -REV * FINAL : GEARS[this.gear - 1] * FINAL;
    const wEng = this.wheelW * ratio, clutch = Math.max(wEng * 9.549, IDLE + thr * 2600);
    this.rpm += (clamp(clutch, IDLE, REDLINE + 150) - this.rpm) * Math.min(1, dt * 22);
    let Te = this.shiftT > 0.08 ? 0 : torque(Math.max(this.rpm, IDLE)) * thr * (0.72 + 0.28 * this.boost) * P.power;
    if (wEng * 9.549 > REDLINE) Te = 0;
    // тяговий контроль лише на прямій: старт чіпкий, а з кермом — задок вільний
    const straight = (1 - clamp(Math.abs(inp.steer) * 2.2, 0, 1)) * (1 - this.drift) * clamp(1 - Math.abs(beta0) * 6, 0, 1);
    const spin = (this.wheelW * P.R * (this.reverse ? -1 : 1) - au) / Math.max(au, 3.5);
    if (!bo) Te *= 1 - straight * clamp((spin - 0.14) * 7, 0, 0.97);
    const engBrake = thr < 0.05 ? clamp(wEng, -1, 1) * (25 + 0.012 * Math.abs(wEng) * 9.549) : 0;
    const Tw = (Te * 0.9 - engBrake) * ratio;

    // --- задні шини, комбіноване ковзання ---
    const muR = sr.mu * P.rearGrip, muF = sf.mu * P.frontGrip;
    const vyr = v - P.b * this.r, dR = Math.max(au, Math.abs(this.wheelW * P.R) * 0.6, 3.5);
    const kx = (this.wheelW * P.R - u) / dR, ky = -vyr / Math.max(au, 3.5);
    const kr = Math.hypot(kx, ky) + 1e-6, Fr = muR * Fzr * curve(kr, 9);
    const Fxr = Fr * kx / kr, Fyr = Fr * ky / kr;
    const I = 3 + 0.16 * ratio * ratio * (this.shiftT > 0.08 ? 0.2 : 1) * (inp.handbrake ? 0 : 1);
    let Tb = brk * (bo ? 250 : 1500) + (inp.handbrake ? 5200 : 0);
    this.wheelW += ((inp.handbrake ? Tw * 0.1 : Tw) - Fxr * P.R) / I * dt;
    const db = Tb / I * dt; this.wheelW = Math.abs(this.wheelW) < db ? 0 : this.wheelW - Math.sign(this.wheelW) * db;

    // --- передні шини ---
    const cd = Math.cos(del), sd = Math.sin(del), vyf = v + P.a * this.r;
    const uf = u * cd + vyf * sd, wf = -u * sd + vyf * cd;
    const kyf = -wf / Math.max(Math.abs(uf), 3.5), kf = Math.abs(kyf) + 1e-6;
    const cap = muF * Fzf; let Flat = cap * curve(kf, 8.5) * Math.sign(kyf);
    const Fbf = -clamp(uf * 4, -1, 1) * Math.min(brk * 9800, cap * 0.92);
    Flat *= Math.sqrt(Math.max(0.12, 1 - (Fbf / cap) ** 2));
    const Fxf = Fbf * cd - Flat * sd, Fyf = Fbf * sd + Flat * cd;
    this.frontW = uf / P.R;

    // --- сумарні сили ---
    const drag = 0.62 * V + (sf.drag + sr.drag) * 0.5 * P.mass;
    let Fx = Fxf + Fxr * (bo ? 0.4 : 1) - 0.42 * V * u - clamp(u, -1, 1) * (190 + drag), Fy = Fyf + Fyr - 0.42 * V * v;
    let Mz = P.a * Fyf - P.b * Fyr;

    // --- дрифт: стан та асисти ---
    const beta = V > 2 ? Math.atan2(v, u) : 0, ang = Math.abs(beta) * 57.3;
    this.slip = V > 4 ? beta : 0;
    const on = V > (this.drifting ? 2.6 : 3.4) && u > 0 && ang > (this.drifting ? P.driftThreshold * 0.55 : P.driftThreshold);
    this.drifting = on;
    this.drift += ((on ? 1 : 0) - this.drift) * dt / (on ? 0.12 : P.gripRecovery);
    const side = -Math.sign(beta);
    if (on) {
      const inn = inp.steer * side;                       // +1: кермо всередину дуги
      let tgt = ((thr > 0.3 ? 32 + 17 * inn : 11 + 16 * inn) + (inp.handbrake ? 14 : 0) - V * 0.1) * clamp(0.45 + V / 18, 0.5, 1);
      tgt = clamp(tgt, inn < -0.5 ? -14 : 4, 62) / 57.3;
      const th = Math.abs(beta), k = 3.4;
      const rDes = clamp(this.path, -1.6, 1.6) + side * k * (tgt - th);
      Mz += P.iz * clamp((rDes - this.r) * 14 * P.driftAssist, -11, 11) * this.drift;
      if (th > 0.92) Mz += P.iz * -side * (th - 0.92) * 30;   // захист від розвороту
      // газ підтримує швидкість та дугу
      const keep = P.keepSpeed * thr * this.drift * clamp(1.3 - V / 24, 0.08, 1) * sr.mu;
      Fx += keep * u / V; Fy += keep * v / V;
      // додаткова доцентрова сила: авто «тримається» дуги, яку просить гравець
      const cen = P.mass * 1.9 * this.drift * clamp(inn + 0.25, -0.6, 1) * side * sr.mu * clamp(V / 14, 0, 1);
      Fx += -v / V * cen; Fy += u / V * cen;
    } else {
      Mz -= this.r * P.iz * (0.9 + (Math.abs(inp.steer) < 0.1 ? 1.6 : 0)) * clamp(V / 10, 0, 1);
    }
    // пончики: на малій швидкості авто не крутиться на місці, а розганяється по дузі
    if (bo) { // зад можна водити кермом навколо загальмованого переду
      const k = 7 * clamp(1.6 - V / 4, 0, 1); Mz += (inp.steer * 0.95 - this.r) * P.iz * k; Fy += (-P.a * this.r - v) * P.mass * k;
    } else if (V < 9 && u > -1 && thr > 0.3) {
      const k = 1 - V / 9, lim = 0.3 + V * 0.2;
      Mz -= (this.r - clamp(this.r, -lim, lim)) * P.iz * 9;
      if (Math.abs(inp.steer) > 0.2) Fx += P.mass * 2.6 * thr * k * Math.max(sr.mu, 0.6);
    }
    if (inp.handbrake && V > 6 && u > 0) Mz += inp.steer * P.iz * 3.2 * (1 - this.drift * 0.7);
    // ледь відчутна стабілізація на парковочних швидкостях
    if (V < 3 && !bo) { const kd = (3 - V) / 3; Fy -= v * P.mass * 5 * kd; Mz -= (this.r - u * Math.tan(del) / L) * P.iz * 6 * kd * (Math.abs(this.wheelW * P.R - u) > 2.5 ? 0.15 : 1); }

    // --- інтегрування ---
    const axb = Fx / P.mass, ayb = Fy / P.mass;
    this.ax += (axb - this.ax) * dt * 9; this.ay += (ayb - this.ay) * dt * 9;
    this.vx += (axb * s + ayb * c) * dt; this.vz += (axb * c - ayb * s) * dt;
    this.r += Mz / P.iz * dt; this.r = clamp(this.r, -3.4, 3.4);
    const Vn = Math.hypot(this.vx, this.vz);
    if (Vn > 3) { const pr = (u * ayb - v * axb) / (V * V + 1); this.path += (pr - this.path) * dt * 14; } else this.path = 0;
    if (thr < 0.02 && Vn < 0.35) { this.vx *= 0.96; this.vz *= 0.96; this.r *= 0.96; }
    this.heading += this.r * dt; this.x += this.vx * dt; this.z += this.vz * dt;
    this.u = u; this.v = v;
    this.rearSlide = Math.hypot(this.wheelW * P.R - u, vyr); this.frontSlide = Math.abs(wf) + (brk > 0.8 ? Math.min(V, 4) * 0.5 : 0);
  }

  private collide(o: Obstacles) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading), rad = 0.93;
    for (const off of [1.42, 0, -1.42]) {
      let px = this.x + s * off, pz = this.z + c * off;
      for (let i = 0; i < o.nSeg; i++) {
        const k = i * 4, x0 = o.segs[k], z0 = o.segs[k + 1], dx = o.segs[k + 2] - x0, dz = o.segs[k + 3] - z0;
        const t = clamp(((px - x0) * dx + (pz - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        const nx = px - x0 - dx * t, nz = pz - z0 - dz * t, d2 = nx * nx + nz * nz;
        if (d2 < rad * rad && d2 > 1e-9) { const d = Math.sqrt(d2); this.push(nx / d, nz / d, rad - d, off); px = this.x + s * off; pz = this.z + c * off; }
      }
      for (const q of o.circles) {
        const nx = px - q.x, nz = pz - q.z, R = rad + q.r, d2 = nx * nx + nz * nz;
        if (d2 < R * R && d2 > 1e-9) {
          if (q.hit && q.hit(this.speed, this.vx, this.vz)) { this.vx *= 0.93; this.vz *= 0.93; this.impact = Math.max(this.impact, 2.5); continue; }
          const d = Math.sqrt(d2); this.push(nx / d, nz / d, R - d, off, q.push ? q : undefined); px = this.x + s * off; pz = this.z + c * off;
        }
      }
    }
  }
  private push(nx: number, nz: number, pen: number, off: number, q?: Obstacles['circles'][number]) {
    const P = params, s = Math.sin(this.heading), c = Math.cos(this.heading);
    if (q) { pen *= .5; } this.x += nx * pen; this.z += nz * pen;
    const rx = s * off, rz = c * off;                          // плече контакту
    const vx = this.vx + this.r * rz - (q ? q.vx! : 0), vz = this.vz - this.r * rx - (q ? q.vz! : 0), vn = vx * nx + vz * nz;
    if (vn >= 0) { q?.push!(nx, nz, 0, 0, 0, pen); return; }
    const arm = rz * nx - rx * nz, j = -1.18 * vn / (1 / P.mass + arm * arm / P.iz + (q ? 1 / q.m! : 0)); if (q) { q.push!(nx, nz, j, this.x + rx - nx * .93, this.z + rz - nz * .93, pen); q.vx! -= nx * j / q.m!; q.vz! -= nz * j / q.m!; }
    const tx = -nz, tz = nx, vt = vx * tx + vz * tz, jt = clamp(-vt * P.mass * 0.2, -0.16 * j, 0.16 * j);
    this.vx += (nx * j + tx * jt) / P.mass; this.vz += (nz * j + tz * jt) / P.mass;
    this.r += (arm * j * 0.55) / P.iz;                         // пом'якшений розворот
    if (-vn > this.impact) { this.impact = -vn; this.impactX = this.x + rx - nx * 0.9; this.impactZ = this.z + rz - nz * 0.9; }
  }
}
/** нормована крива шини: лінійний ріст, пік і м'який спад */
function curve(k: number, B: number) { return Math.sin(1.42 * Math.atan(B * k)); }
