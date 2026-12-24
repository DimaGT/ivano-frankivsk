// Власна модель авто: плоске тверде тіло + дві осі з комбінованим ковзанням (коло тертя),
// чотири навантаження коліс, підресорена маса (крен і кивок із запізненням), релаксація шин, S55 + 7-ст. коробка.
// Кут заносу ніхто не тримає за гравця: він виходить із балансу газу, керма й ваги. Асист лише пом'якшує помилки.
// Осі: heading ψ, вперед = (sinψ, cosψ) у площині XZ, вліво = (cosψ, −sinψ). Поворот вліво — додатний.

export interface Input { throttle: number; brake: number; steer: number; handbrake: boolean; /** зчеплення витиснуте: оберти ростуть, відпустиш — удар по задніх колесах */ clutch?: boolean }
export interface Surface { mu: number; drag: number; kind: number } // kind: 0 асфальт, 1 сніг, 2 лід, 3 бруківка/тротуар
export interface Obstacles { segs: ArrayLike<number>; nSeg: number; circles: { x: number; z: number; r: number; hit?: (speed: number, vx: number, vz: number) => boolean; /** м'який сніг: гальмує, але не б'є */ soft?: boolean; /** рухоме тіло: маса, швидкість і відповідь на удар */ m?: number; vx?: number; vz?: number; push?: (nx: number, nz: number, j: number, px: number, pz: number, pen: number) => void }[] }

export const params = {
  mass: 1620, iz: 2900, a: 1.36, b: 1.45, cg: 0.53, R: 0.345, track: 1.6,
  frontGrip: 1.22, rearGrip: 1.17,
  loadSens: 0.16,         // наскільки падає зчеплення осі, коли вага лягає на одне колесо
  relax: 0.42,            // м, скільки шина мусить прокотитись, щоб набрати бокову силу
  rollHz: 1.75, pitchHz: 1.5, damp: 0.42, // підвіска: частоти й демпфування — від них «важкість» перекладок
  slipD: 0.85, hbYaw: 0.6, steerRate: 3.6,         // рад/с на колесах: кермо не встигає миттєво
  driftThreshold: 11,     // градуси slip angle для входу в дрифт
  gripRecovery: 0.45,     // с, плавний вихід із заносу
  power: 1.0,
};
/** рівні допомоги: caster — наскільки кермо саме йде в контркермо, guard — захист від розвороту, damp — гасіння швидкості зміни кута, hold — м'яке утримання кута; pts — множник очок за складність */
export const ASSIST = [
  { n: 'Автопілот', pts: 1, caster: 1, guard: 0, at: 9, damp: 0, hold: 0 },
  { n: 'Легко', pts: 1.2, caster: 0.96, guard: 14, at: 0.78, damp: 4, hold: 0.2 },
  { n: 'Реально', pts: 1.6, caster: 0.90, guard: 0, at: 9, damp: 3.2, hold: 0 },
  { n: 'Профі', pts: 2.2, caster: 0.80, guard: 0, at: 9, damp: 1.6, hold: 0 },
];

/** параметри «автопілота заносу» */
const AUTO = {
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

/** усе, що відрізняє одну машину від іншої для фізики. mk і rk — вага й оберти відносно M3: від них рахуються гальма й точки перемикання; box — радіус і виліт кіл, якими авто торкається стін */
export interface Motor { P: typeof params; A: typeof AUTO; g: number[]; F: number; rev: number; idle: number; red: number; tq: (rpm: number) => number; mk: number; rk: number; box: [number, number] }
export const M3: Motor = { P: params, A: AUTO, g: GEARS, F: FINAL, rev: REV, idle: IDLE, red: REDLINE, tq: torque, mk: 1, rk: 1, box: [0.93, 1.42] };
/** інша машина: лише те, чим вона не схожа на M3 */
export const motor = (P: Partial<typeof params>, A: Partial<typeof AUTO>, o: Omit<Motor, 'P' | 'A' | 'mk' | 'rk'>): Motor => { const q = { ...params, ...P }; return { ...o, P: q, A: { ...AUTO, mass: q.mass, iz: q.iz, a: q.a, b: q.b, cg: q.cg, R: q.R, keepSpeed: AUTO.keepSpeed * q.mass / params.mass, ...A }, mk: q.mass / params.mass, rk: o.red / REDLINE }; };

export class DriftPhysics {
  /** двигун, коробка, вага й габарити машини, якою їдемо */ E: Motor = M3;
  x = 0; z = 0; heading = 0; vx = 0; vz = 0; r = 0;
  steer = 0; wheelW = 0; frontW = 0; rpm = 900; gear = 1; shiftT = 0; reverse = false;
  slip = 0; drift = 0; drifting = false; speed = 0; u = 0; v = 0;
  ax = 0; ay = 0; rearSlide = 0; frontSlide = 0; load = 0; throttle = 0; boost = 0;
  impact = 0; impactX = 0; impactZ = 0; justShifted = 0;
  /** газ + гальмо на місці: перед тримають гальма, зад буксує */
  burnout = false;
  /** індекс у ASSIST */ assist = 2; /** ручна коробка (на «Автопілоті» завжди автомат); want — прохання перемкнути: +1 чи −1 */ manual = false; want = 0;
  /** підресорена маса: бічне й поздовжнє прискорення, як їх «відчуває» кузов (із запізненням пружин), м/с² */
  roll = 0; pitch = 0; private rollV = 0; private pitchV = 0;
  /** 0–1: зчеплення витиснуте; kick — поштовх після відпускання */ clutch = 0; kick = 0;
  /** тюнінг: потужність, викрут керма 0–1, шини спереду й ззаду; «Автопілот» його не бачить */ mod = { pow: 1, lock: 0, front: 1, rear: 1, /** гальма: сила й те, скільки зчеплення вони вміють забрати */ brk: 0 };
  /** політ (рахує Air.ts): у повітрі; висота над землею й швидкість угору; ніс угору та крен, рад; час у повітрі; land — швидкість удару в крок приземлення; over — ще лежимо на даху, с */
  air = false; up = 0; vUp = 0; nose = 0; lean = 0; wN = 0; wL = 0; airT = 0; land = 0; landN = 0; landL = 0; sit = 0; over = 0; brakeIn = 0;
  private handbrake = false; private path = 0; private fyf = 0; private fyr = 0;

  reset(x: number, z: number, h: number) {
    this.x = x; this.z = z; this.heading = h; this.vx = this.vz = this.r = 0;
    this.steer = this.wheelW = this.frontW = 0; this.gear = 1; this.drift = 0; this.slip = 0; this.fyf = this.fyr = 0; this.path = 0; this.roll = this.rollV = this.pitch = this.pitchV = 0; this.kick = this.clutch = 0; this.reverse = false; this.burnout = false; this.ax = this.ay = 0; this.air = false; this.up = this.vUp = this.nose = this.lean = this.wN = this.wL = this.airT = this.land = this.sit = this.over = 0;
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
    // газ і турбіни мають інерцію: педаль не вмикає 550 Нм миттєво
    const auto = this.assist === 0; this.throttle += (thr - this.throttle) * (auto ? 0.35 : thr > this.throttle ? 0.2 : 0.34);
    if (inp.clutch && !this.reverse && !auto) this.clutch = 1; else { if (this.clutch > 0.5) this.kick = clamp((this.rpm - Math.abs(this.wheelW) * this.E.g[this.gear - 1] * this.E.F * 9.549) / 2600, 0, 1); this.clutch = 0; }
    this.kick = Math.max(0, this.kick - DT / 0.32);
    this.boost += ((thr > 0.5 && this.rpm > 2200 * this.E.rk ? 1 : 0) - this.boost) * (thr > 0.5 ? (auto ? 0.06 : 0.045) : auto ? 0.25 : 0.16);
    this.handbrake = inp.handbrake; this.gearbox(thr, DT);
    for (let i = 0; i < N; i++) { if (auto) this.subAuto(dt, this.throttle, brk, inp, sf, sr); else this.sub(dt, this.throttle, brk, inp, sf, sr); if (obs && (i & 1)) this.collide(obs); }
    if (auto) { this.roll += (this.ay - this.roll) * 0.12; this.pitch += (this.ax - this.pitch) * 0.12; }
    this.speed = Math.hypot(this.vx, this.vz);
  }

  /** крок у повітрі: шини нічого не тримають, авто летить і докручується, як відірвалось */
  glide(inp: Input, obs: Obstacles | null) {
    const DT = 1 / 60, on = this.over > 0; this.impact = 0; this.justShifted = 0; this.burnout = false; this.brakeIn = on ? 0 : inp.brake; this.throttle += ((on ? 0 : inp.throttle) - this.throttle) * .25; this.handbrake = inp.handbrake; const w = inp.handbrake || inp.brake > .3 ? 0 : (this.throttle * 95 + this.speed / this.E.P.R * (1 - this.throttle)); this.wheelW += (w - this.wheelW) * .05; this.rpm += (this.E.idle + this.throttle * (this.E.red - this.E.idle - 200) - this.rpm) * .12; this.steer += clamp((on ? 0 : inp.steer) * .45 - this.steer, -.08, .08);
    this.r = clamp(this.r + (on ? 0 : inp.steer) * .5 * DT, -3.4, 3.4); this.heading += this.r * DT; this.x += this.vx * DT; this.z += this.vz * DT; if (obs && this.up < 2.4) this.collide(obs); const s = Math.sin(this.heading), c = Math.cos(this.heading); this.u = this.vx * s + this.vz * c; this.v = this.vx * c - this.vz * s; this.speed = Math.hypot(this.vx, this.vz); this.slip = this.speed > 4 ? Math.atan2(this.v, this.u) : 0;
    this.drifting = false; this.drift *= .97; this.rearSlide = this.frontSlide = 0; this.ax *= .9; this.ay *= .9; this.roll *= .93; this.pitch *= .93; this.rollV *= .9; this.pitchV *= .9; this.fyf *= .8; this.fyr *= .8; this.path = this.r; this.frontW *= .998;
  }

  private gearbox(thr: number, dt: number) {
    if (this.shiftT > 0) this.shiftT -= dt;
    const slipW = Math.abs(this.wheelW) * this.E.P.R, ground = this.speed;
    // у заносі колеса буксують — орієнтуємось переважно на реальну швидкість
    const ref = ground + (slipW - ground) * (this.drift > 0.4 ? 0.35 : 0.75);
    const rpmAt = (g: number) => ref / this.E.P.R * this.E.g[g - 1] * this.E.F * 9.549;
    if (this.reverse) { this.gear = 1; return; }
    if (this.burnout) { if (this.gear > 2) this.gear = 2; else if (this.gear === 1 && this.rpm > 6800 * this.E.rk && this.shiftT <= 0) { this.gear = 2; this.shiftT = 0.22; this.justShifted = 1; } return; }
    if (this.manual && this.assist) { const g = clamp(this.gear + this.want, 1, this.E.g.length); if (this.want && this.shiftT <= 0 && g !== this.gear) { if (rpmAt(g) < this.E.red + 300) { this.justShifted = this.want; this.gear = g; this.shiftT = this.justShifted > 0 ? 0.16 : 0.14; } this.want = 0; } else if (g === this.gear) this.want = 0; return; }
    if (this.clutch) return;
    // у заносі передачу тримаємо: перемикання посеред дуги збивало б тягу
    if (this.assist && this.speed > 7 && (this.drift > 0.3 || this.handbrake) && this.shiftT <= 0) { if (this.gear < this.E.g.length && this.rpm > 7150 * this.E.rk && rpmAt(this.gear) > 6500 * this.E.rk) { this.gear++; this.shiftT = 0.16; this.justShifted = 1; } else if (this.gear > 2 && rpmAt(this.gear - 1) < 4300 * this.E.rk) { this.gear--; this.shiftT = 0.16; this.justShifted = -1; } return; }
    if (this.shiftT <= 0) {
      if (this.gear < this.E.g.length && rpmAt(this.gear) > (thr > 0.6 ? 6700 : 3600) * this.E.rk) { this.gear++; this.shiftT = 0.22; this.justShifted = 1; }
      else if (this.gear > 1 && rpmAt(this.gear - 1) < (thr > 0.6 ? 5000 : 2300) * this.E.rk) { this.gear--; this.shiftT = 0.2; this.justShifted = -1; }
    }
  }

  private sub(dt: number, thr: number, brk: number, inp: Input, sf: Surface, sr: Surface) {
    const P = this.E.P, A = ASSIST[this.assist], M = this.mod, L = P.a + P.b, bo = this.burnout;
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    const u = this.vx * s + this.vz * c, v = this.vx * c - this.vz * s;
    const V = Math.hypot(u, v), au = Math.abs(u), beta0 = V > 2.5 ? Math.atan2(v, au) : 0;

    // --- кермо: кастор сам тягне колеса у бік руху (контркермо), гравець тисне поверх цього ---
    const maxSteer = 0.58 / (1 + Math.pow(V / 17, 1.6)) + 0.045;
    const fast = clamp((V - 4) / 5, 0, 1) * (u > 0 ? 1 : 0);
    const betaF = Math.atan2(v + P.a * this.r, Math.max(u, 2));
    const cs = clamp(betaF, -0.85 - 0.1 * M.lock, 0.85 + 0.1 * M.lock) * A.caster * fast * clamp((Math.abs(betaF) - 0.05) / 0.12, 0, 1);
    const wide = 0.36 + 0.10 * M.lock, range = maxSteer + (wide - maxSteer) * clamp(this.drift * V / 9, 0, 1) * (maxSteer < wide ? 1 : 0), stop = 0.68 + 0.15 * M.lock;
    const want = clamp(inp.steer * range + cs, -stop, stop);
    this.steer += clamp(want - this.steer, -P.steerRate * (1 + 0.15 * M.lock) * dt, P.steerRate * (1 + 0.15 * M.lock) * dt);
    const del = this.steer;

    // --- підвіска: вага перетікає не миттєво, а разом із кузовом ---
    const W = P.mass * G, wr = 6.2832 * P.rollHz, wp = 6.2832 * P.pitchHz;
    this.rollV += ((this.ay - this.roll) * wr * wr - 2 * P.damp * wr * this.rollV) * dt; this.roll += this.rollV * dt;      // у м/с²: «відчуте» бічне прискорення
    this.pitchV += ((this.ax - this.pitch) * wp * wp - 2 * P.damp * wp * this.pitchV) * dt; this.pitch += this.pitchV * dt;
    const tr = clamp(P.mass * this.pitch * P.cg / L, -W * 0.25, W * 0.25);
    const Fzf = W * P.b / L - tr, Fzr = W * P.a / L + tr;
    // бічний перерозподіл: перевантажене зовнішнє колесо тримає менше, ніж втратило внутрішнє
    const lat = P.mass * this.roll * P.cg / P.track, kf2 = clamp(Math.abs(lat) * 0.56 / (Fzf * 0.5 + 1), 0, 1), kr2 = clamp(Math.abs(lat) * 0.44 / (Fzr * 0.5 + 1), 0, 1);
    const ef = (1 - P.loadSens * kf2 * kf2) * (1 - 0.10 * (Fzf / (W * P.b / L) - 1)), er = (1 - P.loadSens * kr2 * kr2) * (1 - 0.10 * (Fzr / (W * P.a / L) - 1));

    // --- двигун -> задня вісь ---
    const ratio = this.reverse ? -this.E.rev * this.E.F : this.E.g[this.gear - 1] * this.E.F;
    const wEng = this.wheelW * ratio, open = this.clutch > 0.5;
    const eng = open ? this.E.idle + thr * (this.E.red - this.E.idle) : Math.max(wEng * 9.549, this.E.idle + thr * 2600);
    this.rpm += (clamp(eng, this.E.idle, this.E.red + 150) - this.rpm) * Math.min(1, dt * (open ? 7 : this.kick > 0 ? 9 : 22));
    let Te = this.shiftT > 0.08 ? 0 : this.E.tq(Math.max(this.rpm, this.E.idle)) * thr * (0.62 + 0.38 * this.boost) * P.power * M.pow;
    if (wEng * 9.549 > this.E.red) Te = 0;
    if (open) Te = 0; else Te += 620 * this.E.mk * this.kick * this.kick; // накопичена енергія маховика
    // тяговий контроль лише на прямій: старт чіпкий, а з кермом — задок вільний
    const straight = (1 - clamp(Math.abs(inp.steer) * 2.2, 0, 1)) * (1 - this.drift) * clamp(1 - Math.abs(beta0) * 6, 0, 1) * (this.kick > 0 ? 0 : 1);
    const spin = (this.wheelW * P.R * (this.reverse ? -1 : 1) - au) / Math.max(au, 3.5);
    if (!bo) Te *= 1 - straight * clamp((spin - 0.12) * 7, 0, 0.97);
    const engBrake = thr < 0.05 && !open ? clamp(wEng, -1, 1) * (28 + 0.015 * Math.abs(wEng) * 9.549) : 0;
    const Tw = (Te * 0.9 - engBrake) * ratio;

    // --- задні шини, комбіноване ковзання ---
    const muR = sr.mu * P.rearGrip * M.rear * er, muF = sf.mu * P.frontGrip * M.front * ef, rel = Math.min(1, dt * (Math.max(V, 2) / P.relax + 4));
    const vyr = v - P.b * this.r, dR = Math.max(au, Math.abs(this.wheelW * P.R) * P.slipD, 3.5);
    const kx = (this.wheelW * P.R - u) / dR, ky = -vyr / dR; // спільний знаменник: сила йде рівно проти вектора ковзання
    const kr = Math.hypot(kx, ky) + 1e-6, Fr = muR * Fzr * curve(kr, 9);
    const Fxr = Fr * kx / kr; this.fyr += (Fr * ky / kr - this.fyr) * rel; const Fyr = this.fyr;
    const I = 3 + 0.16 * ratio * ratio * (this.shiftT > 0.08 || open ? 0.12 : 1) * (inp.handbrake ? 0 : 1);
    const Tb = (brk * (bo ? 250 : 1500 + 330 * M.brk) + (inp.handbrake ? 5200 : 0)) * this.E.mk;
    this.wheelW += ((inp.handbrake ? Tw * 0.1 : Tw) - Fxr * P.R) / I * dt;
    const db = Tb / I * dt; this.wheelW = Math.abs(this.wheelW) < db ? 0 : this.wheelW - Math.sign(this.wheelW) * db;

    // --- передні шини ---
    const cd = Math.cos(del), sd = Math.sin(del), vyf = v + P.a * this.r;
    const uf = u * cd + vyf * sd, wf = -u * sd + vyf * cd;
    const kyf = -wf / Math.max(Math.abs(uf), 3.5), kf = Math.abs(kyf) + 1e-6;
    const cap = muF * Fzf; this.fyf += (cap * curve(kf, 8.5) * Math.sign(kyf) - this.fyf) * rel; let Flat = this.fyf;
    const Fbf = -clamp(uf * 4, -1, 1) * Math.min(brk * (9800 + 2600 * M.brk) * this.E.mk, cap * (0.92 + 0.07 * M.brk));
    Flat *= Math.sqrt(Math.max(0.12, 1 - (Fbf / cap) ** 2));
    const Fxf = Fbf * cd - Flat * sd, Fyf = Fbf * sd + Flat * cd;
    this.frontW = uf / P.R;

    // --- сумарні сили ---
    const drag = 0.62 * V + (sf.drag + sr.drag) * 0.5 * P.mass;
    let Fx = Fxf + Fxr * (bo ? 0.4 : 1) - 0.42 * V * u - clamp(u, -1, 1) * (190 + drag), Fy = Fyf + Fyr - 0.42 * V * v;
    let Mz = P.a * Fyf - P.b * Fyr;

    // --- дрифт: стан і допомога (на «Профі» її немає) ---
    const beta = V > 2 ? Math.atan2(v, u) : 0, ang = Math.abs(beta) * 57.3;
    this.slip = V > 4 ? beta : 0;
    const on = V > (this.drifting ? 2.6 : 3.4) && u > 0 && ang > (this.drifting ? P.driftThreshold * 0.55 : P.driftThreshold);
    this.drifting = on;
    this.drift += ((on ? 1 : 0) - this.drift) * dt / (on ? 0.12 : P.gripRecovery);
    const side = -Math.sign(beta);
    if (on) {
      const th = Math.abs(beta), k = this.drift * sr.mu;
      // гаситься не обертання, а швидкість зміни кута: зрив повільніший, але рівноваги, яка тримала б занос сама, немає
      Mz -= (this.r - this.path) * P.iz * A.damp * k;
      if (th > A.at) Mz -= P.iz * side * (th - A.at) * A.guard * k;
      if (A.hold && thr > 0.3) { const inn = inp.steer * side; Mz += P.iz * side * clamp((0.56 + 0.2 * inn - th) * 9, -3, 3) * A.hold * k; }
    } else Mz -= this.r * P.iz * (0.5 + (Math.abs(inp.steer) < 0.1 ? 1.2 : 0)) * clamp(V / 10, 0, 1);
    // пончики: на малій швидкості авто не крутиться на місці, а розганяється по дузі
    if (bo) { // зад можна водити кермом навколо загальмованого переду
      const k = 7 * clamp(1.6 - V / 4, 0, 1); Mz += (inp.steer * 0.95 - this.r) * P.iz * k; Fy += (-P.a * this.r - v) * P.mass * k;
    } else if (V < 7 && u > -1 && thr > 0.3) {
      const k = 1 - V / 7, lim = 0.4 + V * 0.24;
      Mz -= (this.r - clamp(this.r, -lim, lim)) * P.iz * 8 * k;
      if (Math.abs(inp.steer) > 0.2) Fx += P.mass * 2.2 * thr * k * Math.max(sr.mu, 0.6);
    }
    if (inp.handbrake && V > 6 && u > 0) Mz += inp.steer * P.iz * P.hbYaw * (1 - this.drift * 0.8);
    // ледь відчутна стабілізація на парковочних швидкостях
    if (V < 3 && !bo) { const kd = (3 - V) / 3; Fy -= v * P.mass * 5 * kd; Mz -= (this.r - u * Math.tan(del) / L) * P.iz * 6 * kd * (Math.abs(this.wheelW * P.R - u) > 2.5 ? 0.15 : 1); }

    // --- інтегрування ---
    const axb = Fx / P.mass, ayb = Fy / P.mass;
    this.ax += (axb - this.ax) * dt * 16; this.ay += (ayb - this.ay) * dt * 16;
    this.vx += (axb * s + ayb * c) * dt; this.vz += (axb * c - ayb * s) * dt;
    this.r += Mz / P.iz * dt; this.r = clamp(this.r, -3.4, 3.4);
    const Vn = Math.hypot(this.vx, this.vz);
    if (Vn > 3) this.path += ((u * ayb - v * axb) / (V * V + 1) - this.path) * dt * 14; else this.path = this.r;
    if (thr < 0.02 && Vn < 0.35) { this.vx *= 0.96; this.vz *= 0.96; this.r *= 0.96; }
    this.heading += this.r * dt; this.x += this.vx * dt; this.z += this.vz * dt;
    this.u = u; this.v = v;
    this.rearSlide = Math.hypot(this.wheelW * P.R - u, vyr); this.frontSlide = Math.abs(wf) + (brk > 0.8 ? Math.min(V, 4) * 0.5 : 0);
  }

  /** «Автопілот»: попередня модель — сама тримає кут і дугу */
  private subAuto(dt: number, thr: number, brk: number, inp: Input, sf: Surface, sr: Surface) {
    const P = this.E.A, L = P.a + P.b, bo = this.burnout;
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
    const ratio = this.reverse ? -this.E.rev * this.E.F : this.E.g[this.gear - 1] * this.E.F;
    const wEng = this.wheelW * ratio, clutch = Math.max(wEng * 9.549, this.E.idle + thr * 2600);
    this.rpm += (clamp(clutch, this.E.idle, this.E.red + 150) - this.rpm) * Math.min(1, dt * 22);
    let Te = this.shiftT > 0.08 ? 0 : this.E.tq(Math.max(this.rpm, this.E.idle)) * thr * (0.72 + 0.28 * this.boost) * P.power;
    if (wEng * 9.549 > this.E.red) Te = 0;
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
    let Tb = (brk * (bo ? 250 : 1500) + (inp.handbrake ? 5200 : 0)) * this.E.mk;
    this.wheelW += ((inp.handbrake ? Tw * 0.1 : Tw) - Fxr * P.R) / I * dt;
    const db = Tb / I * dt; this.wheelW = Math.abs(this.wheelW) < db ? 0 : this.wheelW - Math.sign(this.wheelW) * db;

    // --- передні шини ---
    const cd = Math.cos(del), sd = Math.sin(del), vyf = v + P.a * this.r;
    const uf = u * cd + vyf * sd, wf = -u * sd + vyf * cd;
    const kyf = -wf / Math.max(Math.abs(uf), 3.5), kf = Math.abs(kyf) + 1e-6;
    const cap = muF * Fzf; let Flat = cap * curve(kf, 8.5) * Math.sign(kyf);
    const Fbf = -clamp(uf * 4, -1, 1) * Math.min(brk * 9800 * this.E.mk, cap * 0.92);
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
    const s = Math.sin(this.heading), c = Math.cos(this.heading), [rad, reach] = this.E.box;
    for (const off of reach > 2 ? [reach, reach / 2, 0, -reach / 2, -reach] : [reach, 0, -reach]) {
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
          if (q.hit && q.hit(this.speed, this.vx, this.vz)) { this.vx *= 0.93; this.vz *= 0.93; if (!q.soft) this.impact = Math.max(this.impact, 2.5); continue; }
          const d = Math.sqrt(d2); this.push(nx / d, nz / d, R - d, off, q.push ? q : undefined); px = this.x + s * off; pz = this.z + c * off;
        }
      }
    }
  }
  private push(nx: number, nz: number, pen: number, off: number, q?: Obstacles['circles'][number]) {
    const P = this.E.P, s = Math.sin(this.heading), c = Math.cos(this.heading);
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
