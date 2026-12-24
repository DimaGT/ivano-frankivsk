// Малюнок слідами на льоду: пишемо шлях авто, поки гравець малює, і складаємо з нього картинку «згори», яку можна зберегти чи надіслати.
import { drawLogo } from '../ui/brand';
import type { Game } from './Game';
import { give, stamp } from '../film/frame';
import { esc } from '../ui/GameHud';
import { metres } from './Guide';

export class Art {
  on = false; private P: number[] = []; private len = 0; private free = false; private ice = 0; private f = 0; private said = 0; /** готово: довжина сліду, м */ onDone: ((len: number, free: boolean) => void)[] = [];
  constructor(private game: Game) { game.mods.push({ step: dt => this.step(dt), reset: () => { if (this.free) this.cancel(); this.ice = 0; }, key: c => { if (c !== 'KeyI') return false; if (this.on && this.free) this.finish(); else if (!this.on && this.ice > 0 && !game.busy) this.open(); else return false; return true; } }); }
  start() { this.on = true; this.free = false; this.P = []; this.len = 0; }
  private open() { this.start(); this.free = true; this.game.d.hud.toast('Малюй слідами. Коли готово, натисни ' + (this.game.d.ctl.touch ? 'підказку вгорі' : 'I'), 'good'); this.game.d.audio.chime(2); }
  private cancel() { this.on = this.free = false; this.P = []; this.game.tip('art', ''); }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys; this.f++; if (this.on) { const P = this.P, n = P.length, d = n ? Math.hypot(P[n - 3] - p.x, P[n - 2] - p.z) : 9; if (d > .7 && n < 24000) { if (n) this.len += d; P.push(p.x, p.z, p.heading); } if (this.free) { g.tip('art', `Малюєш, ${metres(this.len)}. ${g.d.ctl.touch ? 'Торкнись' : 'I'} — готово`, () => this.finish()); if (g.busy) this.cancel(); } return; }
    if (this.f % 12) return; const on = g.d.city.frozen && !g.busy && g.d.city.onIce(p.x, p.z) && g.drove > 30; this.ice = on ? this.ice + .2 : 0; if (on && this.ice > 4 && this.said < 3) { if (this.ice < 14) g.tip('art', `Лід — твоє полотно. ${g.d.ctl.touch ? 'Торкнись' : 'I'} — малювати`, () => this.open()); else { this.said++; this.ice = -20; g.tip('art', ''); } } else if (!on) g.tip('art', '');
  }
  finish(title = 'Намальовано на Міському озері', free = this.free) {
    const g = this.game, L = this.len, P = this.P; this.on = this.free = false; g.tip('art', ''); if (P.length < 60 || L < 40) { if (free) g.d.hud.toast('Замало слідів: проїдь більше'); return; } this.onDone.forEach(f => f(L, free)); const c = this.draw(P, title); if (!free) { this.last = c; }
    g.ui.card(`<small>${metres(L)} сліду</small><h2>${esc(title)}</h2><img class="art" alt="Малюнок слідами на льоду" src="${c.toDataURL('image/jpeg', .82)}">`, [{ t: g.d.ctl.touch ? 'Поділитися' : 'Зберегти', k: 'main', keep: true, on: () => void c.toBlob(b => { if (b) void give(b, `caliber-airlines-lid-${stamp()}.jpg`, 'Намальовано заносом на Міському озері'); }, 'image/jpeg', .92) }, { t: 'Далі', on: () => { } }], 'artc', free ? 0 : 0);
  }
  last: HTMLCanvasElement | null = null;
  /** вигляд згори: лід, береги, два сліди від задніх коліс */
  private draw(P: number[], title: string) {
    const W = 1080, H = 1080, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; let a = 1e9, b = 1e9, e = -1e9, f = -1e9; for (let i = 0; i < P.length; i += 3) { a = Math.min(a, P[i]); e = Math.max(e, P[i]); b = Math.min(b, P[i + 1]); f = Math.max(f, P[i + 1]); }
    const k = Math.min(860 / Math.max(30, e - a), 800 / Math.max(30, f - b)), X = (x: number) => W / 2 + (x - (a + e) / 2) * k, Y = (z: number) => 500 + (z - (b + f) / 2) * k; g.fillStyle = '#e4edf6'; g.fillRect(0, 0, W, H); g.beginPath(); for (const w of this.game.d.index.water || []) { for (let i = 0; i < w.length; i += 2) i ? g.lineTo(X(w[i]), Y(w[i + 1])) : g.moveTo(X(w[i]), Y(w[i + 1])); g.closePath(); } const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#9fc3dd'); gr.addColorStop(1, '#6f9fc4'); g.fillStyle = gr; g.fill('evenodd');
    let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647; g.save(); g.clip('evenodd'); g.lineCap = 'round'; for (let i = 0; i < 90; i++) { const x = R() * W, y = R() * H, l = 30 + R() * 160, q = R() * 6.28; g.strokeStyle = `rgba(255,255,255,${.05 + R() * .13})`; g.lineWidth = 1 + R() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); g.stroke(); } for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${.04 + R() * .07})`; g.beginPath(); g.ellipse(R() * W, R() * H, 30 + R() * 90, 12 + R() * 30, R() * 3, 0, 7); g.fill(); } g.restore();
    g.lineJoin = g.lineCap = 'round'; for (const [w, col] of [[Math.max(5, .62 * k), 'rgba(255,255,255,.85)'], [Math.max(2.4, .26 * k), '#17335c']] as [number, string][]) for (const o of [-.8, .8]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let i = 0; i < P.length; i += 3) { const h = P[i + 2], x = X(P[i] - Math.sin(h) * 1.35 + Math.cos(h) * o), y = Y(P[i + 1] - Math.cos(h) * 1.35 - Math.sin(h) * o); if (i && Math.hypot(P[i] - P[i - 3], P[i + 1] - P[i - 2]) < 6) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(12,22,44,.86)'; g.fillRect(0, 960, W, 120); const F = '"Avenir Next","Segoe UI",Roboto,sans-serif'; g.fillStyle = '#fff'; g.font = `700 40px ${F}`; g.fillText(title, 44, 1032); g.font = `italic 800 34px ${F}`; g.textAlign = 'right'; drawLogo(g, 'ember', W - 40, 994, 46, 'right'); return c;
  }
}
