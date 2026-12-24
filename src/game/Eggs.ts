// Пасхалки без завдань: оплески під Драмтеатром, крик із балкона на БАМі, колядка в меню на Різдво. І «рік на фасаді»: зупинився біля старого будинку — дізнався, скільки йому.
import type { Game } from './Game';
import type { Events } from './Events';
import { claps, CLAP_SR } from '../audio/claps';
import { Bells } from '../audio/bells';
import { prefs } from '../game/Save';

type Year = { s: string; p: Float32Array; x: number; z: number; r: number };
const DRAM = { x: 568, z: 555 }, BAM = { x: -2010, z: 1880, r: 420 }, pick = <T,>(l: T[]) => l[Math.random() * l.length | 0];
const BRAVO = ['Браво! Біс!', 'Який вокал! Яка подача!', 'Маестро, ще раз, будь ласка!', 'Партер аплодує стоячи. Гальорка теж, бо холодно.'];
const BALCONY = ['Та скільки можна! Мені о шостій на зміну!', 'Газуй десь на Пасічній, добре?', 'Зараз зійду! От тільки капці знайду.', 'Гарно звучить. Але завтра! Чуєш? Завтра!', 'Тихо там! Дитина щойно заснула.', 'У мене кактус від вашого вихлопу зацвів!'];
/** справжнє Різдво: від вечора 24-го до кінця 25-го грудня */
export const xmasNow = (d = new Date()) => d.getMonth() === 11 && (d.getDate() === 24 && d.getHours() >= 15 || d.getDate() === 25);

export class Eggs {
  private clapped = -99; private t = 0; private rev = 0; private shout = -999; private f = 0; private still = 0; private years: Year[] | null = null; private asked = false; private seen = ''; private c: AudioContext | null = null; private stopAt = 0;
  constructor(private game: Game, events: Events) {
    events.onHonk.push(() => this.bravo()); game.mods.push({ step: dt => this.step(dt), reset: () => { this.still = 0; this.seen = ''; game.tip('year', ''); } }); addEventListener('pointerdown', () => this.carol(), { passive: true }); addEventListener('keydown', () => this.carol());
  }
  private bravo() { const p = this.game.d.car.phys, D = Math.hypot(p.x - DRAM.x, p.z - DRAM.z); if (D > 70 || this.t - this.clapped < 9) return; this.clapped = this.t; this.game.d.audio.once(claps(), CLAP_SR, .5 * Math.min(1, 1.25 - D / 90)); setTimeout(() => this.game.ui.speak('Публіка', pick(BRAVO), 3.5), 900); }
  private step(dt: number) {
    this.t += dt; const g = this.game, p = g.d.car.phys; if (p.throttle > .85 && p.rpm > 4300) this.rev += dt; else this.rev = Math.max(0, this.rev - dt * 2);
    if (this.rev > 1.6) { this.rev = 0; const h = new Date().getHours(); if ((h >= 23 || h < 5) && this.t - this.shout > 75 && Math.hypot(p.x - BAM.x, p.z - BAM.z) < BAM.r && !g.busy) { this.shout = this.t; g.ui.speak('Голос із балкона', pick(BALCONY), 4.5); } }
    if (this.f++ % 15) return; const q = p.speed < .7 && g.drove > 40 && !g.busy; this.still = q ? this.still + dt * 15 : 0; if (this.still > 1.1) this.year(); else if (this.seen && !q) { this.seen = ''; g.tip('year', ''); }
  }
  /** найближчий фасад із відомим роком, до 16 м від авто */
  private year() {
    const g = this.game, p = g.d.car.phys; if (!this.years) { if (this.asked) return; this.asked = true; void fetch('city/years.json').then(r => r.json()).then((l: [string, ...number[]][]) => { this.years = l.map(([s, ...q]) => { const a = new Float32Array(q); let x = 0, z = 0, r = 0; for (let i = 0; i < a.length; i += 2) { x += a[i] / a.length * 2; z += a[i + 1] / a.length * 2; } for (let i = 0; i < a.length; i += 2) r = Math.max(r, Math.hypot(a[i] - x, a[i + 1] - z)); return { s, p: a, x, z, r }; }); }).catch(() => { this.asked = false; }); return; }
    if (this.seen) return; let b = '', d = 16; for (const y of this.years) { if (Math.hypot(y.x - p.x, y.z - p.z) > y.r + d) continue; const a = y.p, n = a.length; for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const dx = a[i] - a[j], dz = a[i + 1] - a[j + 1], t = Math.max(0, Math.min(1, ((p.x - a[j]) * dx + (p.z - a[j + 1]) * dz) / (dx * dx + dz * dz || 1))), D = Math.hypot(p.x - a[j] - dx * t, p.z - a[j + 1] - dz * t); if (D < d) { d = D; b = y.s; } } }
    if (b) { this.seen = b; g.tip('year', b); }
  }
  /** «Тиха ніч» (Ф. Ґрубер, 1818) на дзвонах у меню. У грі звук свій, тож тут окремий маленький вихід */
  carol(force = false) {
    if (!document.body.classList.contains('menu') || this.game.d.audio.muted || Date.now() < this.stopAt || !(force || xmasNow())) return; const c = this.c ||= new AudioContext(); void c.resume(); const g = c.createGain(); g.gain.value = .5; g.connect(c.destination); const e = c.createGain(); e.gain.value = 0; e.connect(c.destination); const len = new Bells(c, g, e, () => Math.max(.3, prefs.vMus)).night(.5); this.stopAt = Date.now() + (len + 40) * 1000;
    const id = setInterval(() => { const off = !document.body.classList.contains('menu') || document.hidden; if (off || Date.now() > this.stopAt - 38e3) { clearInterval(id); g.gain.setTargetAtTime(0, c.currentTime, .25); setTimeout(() => { g.disconnect(); void c.suspend(); }, 1500); } }, 250);
  }
}
