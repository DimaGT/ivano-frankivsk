// «Передай телефон»: двоє — шестеро, одна вулиця, одна спроба кожному. Результати в збереження не йдуть: телефон спільний.
import type { Game } from './Game';
import { show, type Race, type Result } from './Races';
import { clock, esc } from '../ui/GameHud';

interface Player { n: string; v: number; done: boolean; t: number; a: number }
const KEY = 'ifd-party', read = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(q => typeof q === 'string') : []; } catch { return []; } };
export class Party {
  on = false; private list: Player[] = []; private i = 0; private race: Race | null = null; private n = 2; private names = read(); private pick = 0; private open = false; private busy = false;
  constructor(private game: Game, private root: HTMLElement, private play: (v: boolean) => void) {
    game.onFinish.push(o => this.on && !!this.race && o.race.id === this.race.id ? (this.end(o), true) : undefined); game.onQuit.push(() => { if (this.on && !this.busy) setTimeout(() => { if (this.on && !game.races.run) this.lost(); }, 0); }); this.n = Math.max(2, Math.min(6, this.names.length || 2)); this.draw();
  }
  private name(i: number) { return (this.names[i] || '').trim().slice(0, 16) || `Гравець ${i + 1}`; }
  private streets(): [string, () => Race | null][] { const g = this.game, l = g.races.list.filter(r => r.kind !== 'wall' && r.id !== 'school'), p = g.d.car.phys; return [['Найближча', () => g.races.nearest(p.x, p.z)], ['Дрифт дня', () => g.daily || l[0] || null], ['Випадкова', () => l[Math.random() * l.length | 0] || null]]; }
  /** рядок у меню «Їхати» */
  draw() {
    const R = this.root; R.innerHTML = ''; const b = document.createElement('button'); b.textContent = 'Передай телефон'; b.className = this.open ? 'on' : ''; b.setAttribute('aria-expanded', String(this.open)); b.onclick = () => { this.open = !this.open; this.draw(); }; R.append(b); if (!this.open) return;
    const box = document.createElement('div'); box.className = 'party'; const p = document.createElement('p'); p.textContent = 'Одна вулиця, кожному одна спроба. Гра сама підкаже, чия черга.'; const cnt = document.createElement('div'); cnt.className = 'seg'; for (let k = 2; k <= 6; k++) { const q = document.createElement('button'); q.textContent = String(k); q.className = k === this.n ? 'on' : ''; q.setAttribute('aria-label', k + ' гравців'); q.onclick = () => { this.n = k; this.draw(); }; cnt.append(q); }
    const f = document.createElement('div'); f.className = 'names'; for (let i = 0; i < this.n; i++) { const e = document.createElement('input'); e.placeholder = `Гравець ${i + 1}`; e.value = this.names[i] || ''; e.maxLength = 16; e.setAttribute('aria-label', `Ім'я гравця ${i + 1}`); e.oninput = () => { this.names[i] = e.value; try { localStorage.setItem(KEY, JSON.stringify(this.names.slice(0, 6))); } catch { } }; f.append(e); }
    const st = document.createElement('div'); st.className = 'seg'; this.streets().forEach(([t], i) => { const q = document.createElement('button'); q.textContent = t; q.className = i === this.pick ? 'on' : ''; q.onclick = () => { this.pick = i; this.draw(); }; st.append(q); }); const go = document.createElement('button'); go.className = 'act main'; go.textContent = 'Почати'; go.onclick = () => this.begin(); box.append(p, cnt, f, st, go); R.append(box);
  }
  begin(same?: Race) {
    const g = this.game, r = same || this.streets()[this.pick][1](); if (!r) { g.d.hud.toast('Заїзди ще завантажуються'); return; } this.race = r; this.list = Array.from({ length: this.n }, (_, i) => ({ n: this.name(i), v: 0, done: false, t: 0, a: 0 })); if (same) this.list = this.last.slice().reverse(); /* реванш: переможець їде останнім */ this.i = 0; this.on = g.races.guest = true; this.play(true); this.ask();
  }
  private last: Player[] = [];
  private table(all: boolean) { const l = this.list.slice(0, all ? undefined : this.i).sort((a, b) => b.v - a.v); return `<ol class="tab">${l.map((q, i) => `<li class="${i ? '' : 'top'}"><b>${i + 1}</b><span>${esc(q.n)}${q.done ? '' : '<small>не доїхав</small>'}</span><em>${show(this.race, q.v)}</em></li>`).join('')}</ol>`; }
  private ask() { const g = this.game, q = this.list[this.i], r = this.race!; g.duty = true; g.ui.card(`<small>${esc(r.n)}, спроба ${this.i + 1} з ${this.list.length}</small><h2>Кермо бере ${esc(q.n)}</h2>${this.i ? this.table(false) : `<p>${g.races.rule(r)[1]}. На все ${clock(r.limit)}.</p>`}`, [{ t: 'Я за кермом', k: 'main', on: () => { g.duty = false; g.again(r); } }, { t: 'Завершити', on: () => this.stop() }], 'finish'); }
  private end(o: Result) { const q = this.list[this.i]; q.v = o.v; q.done = o.done; q.t = o.time; q.a = o.angle; this.i++; const g = this.game; g.d.audio.chime(o.done ? 6 : 1); if (this.i < this.list.length) { g.d.hud.toast(`${q.n}: ${show(this.race, q.v)}`, 'big'); this.ask(); return; }
    this.last = this.list.slice().sort((a, b) => a.v - b.v).reverse(); const w = this.last[0], tie = this.last.filter(p => p.v === w.v).length > 1, r = this.race!; g.duty = false; g.ui.card(`<small>${esc(r.n)}, усі проїхали</small><h2>${tie ? 'Нічия!' : `Перемога: ${esc(w.n)}`}</h2>${this.table(true)}<p>Найбільший кут ${Math.round(Math.max(...this.list.map(p => p.a)))}°</p>`, [{ t: 'Реванш', k: 'main', on: () => this.begin(r) }, { t: 'Інша вулиця', on: () => { this.pick = 2; this.begin(); } }, { t: 'Закрити', on: () => this.stop() }], 'finish'); }
  private lost() { const g = this.game, r = this.race!; g.duty = true; g.ui.card(`<small>${esc(r.n)}</small><h2>Заїзд перервано</h2><p>${esc(this.list[this.i].n)} може почати ще раз.</p>`, [{ t: 'Ще раз', k: 'main', on: () => { g.duty = false; g.again(r); } }, { t: 'Завершити', on: () => this.stop() }], 'ask'); }
  stop() { const g = this.game; this.busy = true; this.on = false; g.races.guest = g.duty = false; if (g.races.run) g.races.cancel(); this.busy = false; }
}
