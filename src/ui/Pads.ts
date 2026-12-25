// Розкладки для телефона: шість способів тримати машину, картинки до них, вибір і пересування кнопок пальцем.
import { prefs, setPref } from '../game/Save';
import type { Controls } from './Controls';

const G = 'fill="#ffb06a"', S = 'fill="#8fa3d8"', H = 'fill="#5b6da6"', r = (x: number, y: number, w: number, h: number, c: string, q = 4) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" ${c}/>`, ar = (x: number, y: number, d: number) => `<path d="M${x + d * 4} ${y - 6}L${x - d * 5} ${y}L${x + d * 4} ${y + 6}z" fill="#10182e"/>`;
const pedals = r(98, 38, 15, 22, S) + r(116, 38, 15, 22, G) + r(98, 25, 33, 10, H);
/** ключ, назва, опис, малюнок екрана 140×68 */
export const PADS: [string, string, string, string][] = [
  ['stick', 'Повзунок', 'Кермо веде палець, педалі праворуч', r(10, 42, 44, 18, H, 9) + `<circle cx="38" cy="51" r="8" ${S}/>` + pedals],
  ['arrows', 'Стрілки', 'Дві кнопки під лівим пальцем', r(10, 36, 22, 24, S) + r(36, 36, 22, 24, S) + ar(21, 48, 1) + ar(47, 48, -1) + pedals],
  ['wheel', 'Кермо', 'Крутиш, як справжнє', `<circle cx="34" cy="40" r="19" fill="none" stroke="#8fa3d8" stroke-width="5"/><path d="M16 40h36M34 40v18" stroke="#8fa3d8" stroke-width="4"/>` + pedals],
  ['tilt', 'Нахил', 'Кермуєш телефоном, пальці на педалях', r(10, 38, 22, 22, S) + r(10, 24, 22, 11, H) + r(108, 32, 22, 28, G) + '<path d="M56 24a22 22 0 0 1 28 0m0 0v-8m0 8h-8" fill="none" stroke="#f2f4fa" stroke-width="3"/>'],
  ['two', 'Два пальці', 'Газ тисне сам, ти лише кермуєш', r(8, 30, 30, 30, S) + r(102, 30, 30, 30, S) + ar(23, 45, 1) + ar(117, 45, -1) + r(52, 30, 36, 13, H) + r(52, 47, 36, 13, S)],
  ['one', 'Один палець', 'Вгору — газ, униз — гальмо, вбік — кермо', '<circle cx="42" cy="38" r="22" fill="none" stroke="#5b6da6" stroke-width="3" stroke-dasharray="5 4"/><circle cx="49" cy="29" r="9" ' + S + '/>' + r(104, 34, 26, 26, H)],
];
export const padSvg = (k: string) => `<svg viewBox="0 0 140 68" aria-hidden="true"><rect x="1" y="1" width="138" height="66" rx="10" fill="#10182e" stroke="#3a4a7c" stroke-width="2"/>${(PADS.find(p => p[0] === k) || PADS[0])[3]}</svg>`;
export const padName = () => (PADS.find(p => p[0] === prefs.pad) || PADS[0])[1];

/** картки вибору; те саме в меню й під час знайомства */
export function picker(ctl: Controls, done: () => void = () => { }) {
  const d = document.createElement('div'), mark = () => d.querySelectorAll<HTMLElement>('button').forEach(b => { const v = b.dataset.p === (prefs.pad || 'stick'); b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); }); d.className = 'pads';
  d.innerHTML = PADS.map(([k, n, t]) => `<button data-p="${k}">${padSvg(k)}<span>${n}<small>${t}</small></span></button>`).join(''); mark();
  d.addEventListener('click', async e => { const k = (e.target as HTMLElement).closest<HTMLElement>('[data-p]')?.dataset.p; if (!k) return; if (k === 'tilt' && !await ctl.tilt()) { const s = d.querySelector('[data-p=tilt] small')!; s.textContent = 'Телефон не дав доступу до датчика нахилу'; return; } setPref('pad', k); mark(); ctl.layout(); done(); }); return d;
}
/** пересування: кожну групу кнопок тягнуть пальцем, місце запам'ятовується окремо для розкладки й повороту екрана */
export function arrange(ctl: Controls, done: () => void) {
  const root = document.querySelector<HTMLElement>('#touch')!, B = document.body, bar = document.createElement('div'); bar.id = 'padbar'; bar.innerHTML = '<p>Тягни кнопки, куди зручно</p><input type="range" min=".7" max="1.4" step=".05" aria-label="Розмір кнопок"><div><button data-x="0">Як було</button><button data-x="1" class="main">Готово</button></div>'; B.append(bar); B.classList.add('padedit'); const size = bar.querySelector('input')!; size.value = String(prefs.size); size.oninput = () => { setPref('size', +size.value); ctl.layout(); };
  let el: HTMLElement | null = null, x = 0, y = 0, id = -1; const down = (e: PointerEvent) => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-m]'); e.preventDefault(); e.stopPropagation(); if (!t || id >= 0) return; el = t; id = e.pointerId; const p = ctl.place(t.dataset.m!); x = e.clientX - p[0]; y = e.clientY - p[1]; root.setPointerCapture(id); t.classList.add('held'); };
  const move = (e: PointerEvent) => { if (!el || e.pointerId !== id) return; e.stopPropagation(); const k = el.dataset.m!, old = ctl.place(k), b = el.getBoundingClientRect(); let a = e.clientX - x, c = e.clientY - y; /* не даємо сховати кнопку за край */ const l = b.left - old[0], t = b.top - old[1]; a = Math.max(6 - l, Math.min(innerWidth - 6 - b.width - l, a)); c = Math.max(6 - t, Math.min(innerHeight - 6 - b.height - t, c)); ctl.move(k, a, c); }, up = (e: PointerEvent) => { if (e.pointerId !== id) return; el?.classList.remove('held'); el = null; id = -1; };
  root.addEventListener('pointerdown', down, true); root.addEventListener('pointermove', move, true); root.addEventListener('pointerup', up, true); root.addEventListener('pointercancel', up, true);
  bar.addEventListener('click', e => { const q = (e.target as HTMLElement).closest<HTMLElement>('[data-x]')?.dataset.x; if (!q) return; if (q === '0') { ctl.move('', 0, 0); setPref('size', 1); size.value = '1'; ctl.layout(); return; } root.removeEventListener('pointerdown', down, true); root.removeEventListener('pointermove', move, true); root.removeEventListener('pointerup', up, true); root.removeEventListener('pointercancel', up, true); bar.remove(); B.classList.remove('padedit'); done(); });
}
/** перше знайомство на телефоні: спершу руки, потім дорога */
export function askPads(ctl: Controls, done: () => void) { const d = document.createElement('div'); d.id = 'padask'; d.innerHTML = '<div class="box"><h2>Як зручніше кермувати?</h2><p>Вибери розкладку. Змінити її чи посунути кнопки можна в меню «Керування».</p></div>'; const b = document.createElement('button'); b.className = 'act main'; b.textContent = 'Далі'; b.onclick = () => { d.remove(); document.body.classList.remove('asking'); done(); }; d.firstElementChild!.append(picker(ctl), b); document.body.append(d); document.body.classList.add('asking'); }
