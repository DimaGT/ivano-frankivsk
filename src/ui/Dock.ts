// Швидкі кнопки в грі: іконка, підпис, клавіша. Те саме, що з клавіатури, але видно й пальцем досяжно.
import type { Controls } from './Controls';
import { prefs } from '../game/Save';
import { icon } from './icons';
const L: [string, string, string, string][] = [['KeyJ', 'phone', 'Телефон', 'J'], ['KeyM', 'map', 'Карта', 'M'], ['Comma', 'win', 'Вікно', 'Б'], ['KeyR', 'car', 'В авто', 'R'], ['Slash', 'keys', 'Розкладка', '/'], ['Escape', 'menu', 'Меню', 'Esc']];
export class Dock {
  private b: HTMLElement[] = []; private was = -1;
  constructor(ctl: Controls) { const el = document.querySelector<HTMLElement>('#dock')!; el.innerHTML = L.map(([c, i, t, k]) => `<button data-c="${c}" aria-label="${t}" title="${t} (${k})">${icon(i)}<span>${t}</span><kbd>${k}</kbd></button>`).join(''); this.b = [...el.children] as HTMLElement[]; el.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-c]'); if (!b) return; b.blur(); ctl.onKey(b.dataset.c!); }); }
  /** стан вікна */ draw() { if (prefs.win === this.was) return; this.was = prefs.win; const b = this.b[2]; b.classList.toggle('on', !!prefs.win); b.querySelector('svg')!.outerHTML = icon(prefs.win ? 'winUp' : 'win'); }
}
