// Стенд для подій: відкрий гру з ?stand (або ?stand=mazepy) на екрані з геймпадом. Будь-яка кнопка — одна спроба, потім ім'я й таблиця дня. Гравець пішов — гра сама вертається на заставку. Рекорди й гроші власника не чіпаються.
import type { Game } from './Game';
import type { Race, Result } from './Races';
import { esc, num } from '../ui/GameHud';
import { qr } from '../ui/qr';
import { drawLogo, logo } from '../ui/brand';

interface Row { n: string; v: number } const KEY = 'ifd-stand', IDLE = 25, NAME = 30;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const load = (): Row[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v.d === today() && Array.isArray(v.l) ? v.l : []; } catch { return []; } };
export class Stand {
  on = false; /** 0 заставка, 1 заїзд, 2 ім'я */ st = 0; private el = document.createElement('div'); private race: Race | null = null; private t = 0; private row: Row | null = null; private pad = false; private lvl = 1; private old = 0;
  constructor(private game: Game, private play: (v: boolean) => void) {
    const id = new URLSearchParams(location.search).get('stand'); if (id === null) return; logo('ember'); this.on = true; game.duty = true; this.el.id = 'stand'; document.body.append(this.el); document.body.classList.add('standing');
    const wait = () => { const L = game.races.list; if (!L.length || document.querySelector<HTMLButtonElement>('#go')!.disabled) { setTimeout(wait, 200); return; } this.race = L.find(r => r.id === id) || L.find(r => r.id === 'mazepy') || L[0]; this.old = game.d.car.phys.assist; this.idle(); }; wait();
    game.onFinish.push(o => this.st === 1 && o.race.id === this.race?.id ? (this.end(o), true) : undefined); game.onQuit.push(() => { if (this.st === 1) setTimeout(() => { if (this.st === 1 && !game.races.run) this.idle(); }, 0); });
    addEventListener('keydown', e => { if (!this.on || this.st === 1 || !this.race) return; if (e.code === 'Escape') { e.stopImmediatePropagation(); this.off(); return; } if (this.st === 2 && e.target instanceof HTMLInputElement) { this.t = 0; if (e.code !== 'Enter') return; } e.stopImmediatePropagation(); e.preventDefault(); if (e.repeat) return; if (this.st === 0) this.begin(); else if (e.code === 'Enter') this.keep(); }, true);
    this.el.addEventListener('click', e => { if (this.st === 0) this.begin(); else if (this.st === 2 && (e.target as HTMLElement).closest('button')) this.keep(); }); setInterval(() => this.tick(), 100);
  }
  /** раз на десяту секунди: геймпад і чи не пішов гравець */
  private tick() {
    if (!this.on || !this.race) return; this.t += .1; const g = navigator.getGamepads?.() || []; let hit = false; for (const q of g) if (q?.buttons.some(b => b.pressed)) hit = true; const edge = hit && !this.pad; this.pad = hit;
    if (this.st === 0) { if (edge && this.t > 1) this.begin(); return; } if (this.st === 2) { if (edge && this.t > 1.5) this.keep(); else if (this.t > NAME) this.keep(); else { const e = this.el.querySelector('em.sec'); if (e) e.textContent = String(Math.ceil(NAME - this.t)); } return; }
    const p = this.game.d.car.phys; if (p.speed > 1.5 || p.throttle > .1) this.t = 0; if (this.t > IDLE) { this.game.races.cancel(); this.idle(); }
  }
  private table(hi: Row | null) { const l = load(); return l.length ? `<ol>${l.slice(0, 8).map((r, i) => `<li class="${hi && r.n === hi.n && r.v === hi.v ? 'me' : ''}"><b>${i + 1}</b><span>${esc(r.n)}</span><em>${num(r.v)}</em></li>`).join('')}</ol>` : '<p class="first">Сьогодні ще ніхто не їздив. Будь першим.</p>'; }
  private idle() {
    this.st = 0; this.t = 0; this.game.duty = true; this.game.races.guest = false; this.play(false); this.el.className = 'on'; this.el.innerHTML = `<div class="l"><canvas class="lg"></canvas><h1>Хвилина боком</h1><p>${esc(this.race!.n)}, Івано-Франківськ. Одна спроба, без реєстрації.</p><button type="button">${matchMedia('(pointer: coarse)').matches ? 'Торкнись екрана' : 'Натисни будь-яку кнопку'}</button><div class="qr"><canvas></canvas><span>Гра на твоєму телефоні</span></div></div><div class="r"><h2>Таблиця дня</h2>${this.table(this.row)}</div>`; this.row = null;
    const c = this.el.querySelector<HTMLCanvasElement>('.lg')!; c.width = 720; c.height = 101; const put = () => { const g = c.getContext('2d')!; g.clearRect(0, 0, 720, 101); drawLogo(g, 'ember', 0, 0, 100); }; put(); setTimeout(put, 1200);
    const q = this.el.querySelector<HTMLCanvasElement>('.qr canvas')!, M = qr(location.origin + location.pathname), n = M.length + 8, k = 6; q.width = q.height = n * k; const g = q.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, n * k, n * k); g.fillStyle = '#111'; M.forEach((r, y) => r.forEach((v, x) => { if (v) g.fillRect((x + 4) * k, (y + 4) * k, k, k); }));
  }
  private begin() { const g = this.game; this.st = 1; this.t = 0; this.el.className = ''; this.el.innerHTML = ''; g.duty = false; g.races.guest = true; g.d.car.phys.assist = this.lvl; this.play(true); g.again(this.race!); }
  private end(o: Result) { const g = this.game; this.st = 2; this.t = 0; g.duty = true; this.row = { n: '', v: o.v }; const at = load().filter(r => r.v > o.v).length + 1; this.play(false); this.el.className = 'on ask'; this.el.innerHTML = `<div class="l"><h2>${o.done ? 'Доїхав!' : 'Час вийшов'}</h2><p class="big">${num(o.v)}</p><p>${at === 1 ? 'Перше місце сьогодні' : at + '-те місце сьогодні'}. Найбільший кут ${Math.round(o.angle)}°.</p><input maxlength="14" placeholder="Твоє ім’я" aria-label="Твоє ім’я"><button type="button">Записати</button><small>Далі через <em class="sec">${NAME}</em> с</small></div><div class="r"><h2>Таблиця дня</h2>${this.table(null)}</div>`; setTimeout(() => this.el.querySelector('input')?.focus(), 700); g.d.audio.chime(o.done ? 7 : 2); }
  private keep() { const r = this.row; if (r) { r.n = this.el.querySelector('input')?.value.trim().slice(0, 14) || 'Гість'; if (r.v > 0) { const l = [...load(), r].sort((a, b) => b.v - a.v).slice(0, 50); try { localStorage.setItem(KEY, JSON.stringify({ d: today(), l })); } catch { } } } this.idle(); }
  /** Escape: власник закриває стенд, гра стає звичайною */ private off() { this.on = false; this.st = 0; this.el.remove(); document.body.classList.remove('standing'); this.game.duty = false; this.game.races.guest = false; this.game.d.car.phys.assist = this.old; }
}
