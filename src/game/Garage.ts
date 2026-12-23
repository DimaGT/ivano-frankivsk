// Ательє: що можна купити, що куплено, що стоїть на авто. Вибір видно на машині ще до покупки. Самі речі ставлять інші модулі через on().
import type { Save } from './Save';
import type { Controls } from '../ui/Controls';
import { num } from '../ui/GameHud';

type Val = number | string;
export interface Item { v: Val; n: string; price: number; /** дрібний рядок під назвою */ d?: string; /** колір кружечка */ c?: string }
export interface Slot { k: string; t: string; d?: string; items: Item[]; /** витратне: купують щоразу, може загубитись */ once?: boolean; /** що показати під рядком, коли щось стоїть */ more?: (g: Garage) => HTMLElement | null; /** впливає на їзду */ power?: boolean }
export interface Section { t: string; d?: string; slots: Slot[] }

export class Garage {
  sections: Section[] = []; private pre: Record<string, Val> = {}; private hooks: Record<string, ((v: Val) => void)[]> = {}; private el = document.querySelector<HTMLElement>('#shop')!; onBuy: (s: Slot, i: Item) => void = () => { }; private openT = '';
  constructor(public save: Save, public ctl: Controls) { this.el.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]'); if (b) this.pick(b.dataset.k!, +b.dataset.i!); else { const q = (e.target as HTMLElement).closest<HTMLElement>('[data-buy]'); if (q) this.buy(q.dataset.buy!); } }); }
  add(...s: Section[]) { this.sections.push(...s); }
  /** слухач: спрацьовує від примірки, покупки й завантаження */
  on(k: string, f: (v: Val) => void) { (this.hooks[k] ||= []).push(f); }
  slot(k: string) { for (const s of this.sections) for (const q of s.slots) if (q.k === k) return q; return null; }
  /** що стоїть зараз (без примірки) */
  fit(k: string): Val { const s = this.slot(k), v = this.save.d.fit[k]; return v !== undefined && s?.items.some(i => i.v === v) ? v : s?.items[0].v ?? v ?? 0; }
  /** що видно на авто: примірка важливіша */
  val(k: string): Val { return this.pre[k] ?? this.fit(k); }
  /** вільне значення без ціни: колір, режим */
  get(k: string, d: number) { const v = this.save.d.fit[k]; return typeof v === 'number' ? v : d; }
  set(k: string, v: Val) { this.save.d.fit[k] = v; this.save.touch(); this.fire(k); }
  price(s: Slot, i: Item) { return s.k === 'tree' && i.v === 'net' && !this.save.flag('tree1') ? 0 : i.price; }
  owns(s: Slot, i: Item) { return s.once ? this.fit(s.k) === i.v || i === s.items[0] : i.price === 0 || this.save.has(s.k + ':' + i.v); }
  /** чи куплено щось, що змінює їзду */
  get tuned() { return this.sections.some(q => q.slots.some(s => s.power && this.fit(s.k) !== s.items[0].v)); }
  private fire(k: string) { for (const f of this.hooks[k] || []) f(this.val(k)); }
  applyAll() { for (const k in this.hooks) this.fire(k); }
  private pick(k: string, n: number) { const s = this.slot(k)!, i = s.items[n]; if (this.owns(s, i)) { delete this.pre[k]; if (this.fit(k) !== i.v) this.set(k, i.v); } else this.pre[k] = i.v; this.fire(k); this.draw(); }
  private buy(k: string) { const s = this.slot(k)!, i = s.items.find(q => q.v === this.pre[k]); if (!i) return; const p = this.price(s, i); if (p && !this.save.pay(-p)) { this.draw(); return; } if (s.k === 'tree' && i.v === 'net') this.save.flag('tree1', 1); /* перша ялинка — подарунок */ if (!s.once && !this.save.has(k + ':' + i.v)) this.save.d.own.push(k + ':' + i.v); delete this.pre[k]; this.set(k, i.v); this.onBuy(s, i); this.draw(); }
  /** меню закрили: непридбане знімається */
  leave() { const l = Object.keys(this.pre); this.pre = {}; for (const k of l) this.fire(k); }
  draw() {
    const keep = new Set([...this.el.querySelectorAll<HTMLDetailsElement>('details[open]')].map(d => d.dataset.t)), first = !this.el.childElementCount; this.el.innerHTML = ''; this.sections.forEach((q, n) => {
      const D = document.createElement('details'); D.dataset.t = q.t; D.open = first ? n === 0 : keep.has(q.t); D.innerHTML = `<summary>${q.t}</summary>${q.d ? `<p class="note">${q.d}</p>` : ''}`; for (const s of q.slots) {
        const r = document.createElement('div'), cur = this.val(s.k); r.className = 'slot'; r.innerHTML = `<label>${s.t}</label>`; const g = document.createElement('div'); g.className = 'seg'; s.items.forEach((i, j) => { const b = document.createElement('button'), own = this.owns(s, i), p = this.price(s, i); b.className = 'item' + (i.v === cur ? this.pre[s.k] !== undefined ? ' try' : ' on' : ''); b.dataset.k = s.k; b.dataset.i = String(j); b.innerHTML = `${i.c ? `<i style="background:${i.c}"></i>` : ''}<span>${i.n}<small>${i.d ? i.d + (own && (!s.once || i === s.items[0]) ? '' : ', ') : ''}${own ? i.d ? '' : i.price ? 'куплено' : '' : p ? num(p) + ' ₴' : 'подарунок'}</small></span>`; if (!b.querySelector('small')!.textContent) b.querySelector('small')!.remove(); g.append(b); }); r.append(g);
        const t = s.items.find(i => i.v === this.pre[s.k]); if (t) { const p = this.price(s, t), miss = p - this.save.d.money, b = document.createElement('button'); b.className = 'buy'; b.dataset.buy = s.k; (b as HTMLButtonElement).disabled = miss > 0; b.textContent = miss > 0 ? `«${t.n}»: бракує ${num(miss)} ₴` : p ? `Купити «${t.n}» за ${num(p)} ₴` : `Забрати «${t.n}»`; r.append(b); } if (s.d) { const d = document.createElement('p'); d.className = 'note'; d.textContent = s.d; r.append(d); }
        const m = cur !== s.items[0].v && s.more?.(this); if (m) r.append(m); D.append(r); } this.el.append(D); }); void this.openT;
  }
  /** рядок кнопок для безкоштовного вибору */
  choice(k: string, names: string[], d = 0) { const g = document.createElement('div'); g.className = 'seg'; names.forEach((n, i) => { const b = document.createElement('button'); b.textContent = n; b.className = this.get(k, d) === i ? 'on' : ''; b.onclick = () => { this.set(k, i); this.draw(); }; g.append(b); }); return g; }
  hue(k: string, d: number) { const i = document.createElement('input'); i.type = 'range'; i.className = 'hue'; i.min = '0'; i.max = '1'; i.step = '.01'; i.value = String(this.get(k, d)); i.setAttribute('aria-label', 'Колір'); i.oninput = () => this.set(k, +i.value); return i; }
}
