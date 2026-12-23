import { ASSIST, type DriftPhysics } from '../car/DriftPhysics';
const LS = 'if-drift-records';
export class Score {
  total = 0; cur = 0; combo = 1; active = false; grace = 0; time = 0; near = 0; best = 0; streets: Record<string, number> = {}; private street = ''; events: { t: string; k: string }[] = []; private nearCd = 0; private crowdT = 0; /** людей, що дивляться */ crowd = 0; private dir = 0;
  constructor() { try { const d = JSON.parse(localStorage.getItem(LS) || '{}'); this.best = d.best || 0; this.streets = d.streets || {}; } catch { } }
  private save() { try { localStorage.setItem(LS, JSON.stringify({ best: this.best, streets: this.streets })); } catch { } }
  step(p: DriftPhysics, dt: number, street: string, wall: number, paved: boolean) {
    const a = Math.abs(p.slip) * 57.3, V = p.speed, on = p.drifting && a > 12 && a < 100 && V > 7; this.nearCd -= dt;
    if (p.impact > 3.2 && (this.cur > 0)) { if (this.cur > 150) this.events.push({ t: 'Комбо втрачено', k: 'bad' }); this.reset(); return; }
    if (on) {
      if (!this.active) { this.active = true; if (this.cur === 0) { this.time = 0; this.dir = 0; } } if (street) this.street = street; this.time += dt; this.grace = 1.5; this.cur += a * V * dt * .32 * ASSIST[p.assist].pts * this.combo * (paved ? 1 : .55); const c = Math.min(8, 1 + Math.floor(this.time / 2.4)); 
      const s = Math.sign(p.slip); if (this.dir && s !== this.dir && a > 16) { this.time += 1; this.cur += 120 * this.combo; this.events.push({ t: 'Перекладка +' + 120 * this.combo, k: 'good' }); this.dir = s; } if (a > 16) this.dir = s; if (c > this.combo) { this.combo = c; this.events.push({ t: '×' + c, k: 'combo' }); }
      if (wall < 1.75 && V > 9 && this.nearCd < 0) { this.nearCd = 1.4; const b = 200 * this.combo; this.cur += b; this.near++; this.events.push({ t: 'Впритул +' + b, k: 'good' }); }
      if (this.crowd > 1 && a > 14) { this.crowdT += dt; if (this.crowdT > 1.6) { this.crowdT = 0; const b = 12 * Math.min(12, this.crowd) * this.combo; this.cur += b; this.events.push({ t: 'Глядачі +' + b, k: 'good' }); } }
    } else { this.active = false; if (this.cur > 0) { this.grace -= dt; if (this.grace <= 0) this.bank(); } }
  }
  private bank() {
    const v = Math.round(this.cur); if (v > 60) { this.total += v; const w = v > 12000 ? 'ЛЕГЕНДА СТАНИСЛАВОВА' : v > 6000 ? 'ВОГОНЬ' : v > 2500 ? 'КРАСИВО' : v > 900 ? 'ДОБРЕ' : ''; this.events.push({ t: (w ? w + '  ' : '') + '+' + v.toLocaleString('uk-UA'), k: 'bank' }); if (this.street && v > (this.streets[this.street] || 0)) { if (this.streets[this.street] || v > 900) this.events.push({ t: 'Рекорд: ' + this.street, k: 'rec' }); this.streets[this.street] = v; } this.best = Math.max(this.best, v); this.save(); } this.reset();
  }
  reset() { this.cur = 0; this.combo = 1; this.time = 0; this.active = false; this.dir = 0; }
}
