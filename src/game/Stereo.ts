// Що чує машина: міряє вулицю для відлуння, керує магнітолою і показує її на екрані.
import type { Game } from './Game';
import { DIAL, STATIONS, SILENT, OWN } from '../audio/Radio';
import { prefs } from './Save';
import { U } from '../scene/shared';
import type { Room } from '../audio/Echo';
import { esc } from '../ui/GameHud';

const LITE = matchMedia('(pointer: coarse)').matches;
export class Stereo {
  room: Room = { l: 60, r: 60, roof: 0, yard: 0 }; private f = 0; private el = document.querySelector<HTMLElement>('#radio')!; private t = 0; private shown = '';
  constructor(private game: Game) {
    const R = game.d.audio.radio; R.onChange = () => { this.draw(true); this.menu(); }; game.mods.push({ step: () => this.step(), render: (dt, on) => this.render(dt, on), key: c => { if (c === 'KeyE') R.next(1); else if (c === 'KeyZ') R.next(-1); else if (c === 'KeyX') R.toggle(); else return false; this.draw(true); return true; } });
    let x0 = 0, moved = false; this.el.addEventListener('pointerdown', e => { x0 = e.clientX; moved = false; this.el.setPointerCapture(e.pointerId); }); this.el.addEventListener('pointermove', e => { if (!moved && this.el.hasPointerCapture(e.pointerId) && Math.abs(e.clientX - x0) > 34) { moved = true; R.next(e.clientX < x0 ? 1 : -1); } }); this.el.addEventListener('pointerup', () => { if (!moved) R.toggle(); }); this.draw(); this.menu();
  }
  /** кілька променів кілька разів на секунду */
  private step() {
    if (this.f++ % (LITE ? 24 : 9)) return; const c = this.game.d.city, p = this.game.d.car.phys, dk = c.deck(p.x, p.z), M = 60, h = p.heading; let l = M, r = M, s = 0; /* + — ліворуч */
    for (const a of LITE ? [1.57] : [1.57, 1.0, 2.1]) for (const k of [1, -1]) { const d = c.ray(p.x, p.z, Math.sin(h + a * k), Math.cos(h + a * k), M); if (d < 44) s++; const e = d * Math.max(.6, Math.sin(a)); if (k > 0) l = Math.min(l, e); else r = Math.min(r, e); }
    if (this.game.d.car.surfs[2].kind === 2) l = r = M; /* озеро: берег далеко, сухо */ const o = this.room; o.l = l; o.r = r; o.roof = dk && !c.onDeck && dk.y > 2.6 ? 1 : 0; o.yard = !o.roof && l > 11 && r > 11 && l < 42 && r < 42 && s >= (LITE ? 2 : 5) ? 1 : 0;
  }
  private render(dt: number, on: boolean) {
    const d = this.game.d, A = d.audio, p = d.car.phys; if (!on) return; A.room(this.room); { const m = this.game.away === 'foot' ? this.game.avoid.get('me') : null; A.radio.far = m ? 1 / (1 + (Math.hypot(m.x - p.x, m.z - p.z) / 11) ** 1.6) : 1; } A.radio.update(d.follow.cockpit, Math.max(Math.min(1, Math.max(0, (p.rpm - 4600) / 2400)) * p.throttle, p.drifting ? .7 : 0), this.room.roof); U.uBeat.value = A.radio.beat; if (this.t > 0 && (this.t -= dt) <= 0) this.draw();
  }
  /** рядок унизу: станція, трек, автор */
  private draw(flash = false) {
    const R = this.game.d.audio.radio, t = R.track; if (flash) this.t = 6; const h = R.st < 0 ? '<b>Магнітола</b><span>' + (LITE ? 'Торкнись' : 'E вмикає музику') + '</span>' : R.st === SILENT ? '<b>Магнітола</b><span>Тиша</span>' : `<b>${esc(t?.n || '')}</b><span>${esc([t?.a, STATIONS[R.st]].filter(Boolean).join(', '))}${R.playing ? '' : ', пауза'}</span>`;
    if (h !== this.shown) { this.shown = h; this.el.innerHTML = `<i></i><div>${h}</div>`; } this.el.className = [this.t > 0 || R.st < 0 ? 'on' : '', R.playing ? 'play' : '', R.st < 0 ? 'ask' : ''].join(' '); this.game.d.hud.radio = R.playing && t ? t.n : '';
  }
  onWin: (v: boolean) => void = () => { }; redraw() { this.menu(); }
  /** рядок у меню */
  private menu() {
    const R = this.game.d.audio.radio, el = document.querySelector<HTMLElement>('#radioSet'); if (!el) return; el.innerHTML = ''; const seg = document.createElement('div'); seg.className = 'seg'; [...DIAL, SILENT].forEach(k => { const n = STATIONS[k]; if (!R.has(k) && k !== OWN) return; const b = document.createElement('button'); b.textContent = n; b.className = R.st === k ? 'on' : ''; b.onclick = () => k === OWN && !R.has(k) ? pick() : R.station(k); seg.append(b); }); const note = document.createElement('small');
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.multiple = true; inp.hidden = true; const pick = () => inp.click(); inp.onchange = async () => { if (inp.files?.length && await R.add(inp.files)) R.station(OWN); }; const row = document.createElement('div'); row.className = 'seg own'; const add = document.createElement('button'); add.textContent = 'Додати свої треки'; add.onclick = pick; row.append(add); if (R.has(OWN)) { const x = document.createElement('button'); x.textContent = `Прибрати всі (${R.lists[OWN].length})`; x.onclick = () => void R.clear(); row.append(x); }
    const win = document.createElement('div'); win.className = 'seg'; ['Вікна піднято', 'Вікна опущено'].forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; b.className = !!prefs.win === !!i ? 'on' : ''; b.onclick = () => { this.onWin(!!i); this.menu(); }; win.append(b); });
    note.textContent = R.has(OWN) ? 'Твої файли лишаються на цьому пристрої. У кліпи ця музика не потрапляє.' : 'Можна грати під власні файли: вони нікуди не надсилаються.'; el.append(seg, win, row, note, inp); void prefs;
  }
}
