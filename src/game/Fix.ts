// «Виправ свій будинок»: мешканець каже, скільки поверхів, який колір і що не так. Є сервер — пропозиція лягає в чергу на перевірку автору гри; нема — виходить готовий текст, який можна надіслати самому.
import type { Game } from './Game';
import { API } from '../net/Cloud';
import { esc } from '../ui/GameHud';
import { placeLink, share } from './Share';

const COL: [string, string][] = [['білий', '#efece4'], ['жовтий', '#e2bf6a'], ['бежевий', '#cdb491'], ['рожевий', '#d99a90'], ['цегла', '#9c4a34'], ['зелений', '#8fae8a'], ['блакитний', '#93b3cf'], ['сірий', '#8d9096'], ['темний', '#3b3f47']];
export function fixForm(g: Game, n: string, x: number, z: number) {
  let col = ''; const read = () => { const v = (s: string) => document.querySelector<HTMLInputElement>(s)?.value.trim() || ''; return { addr: n.slice(0, 80), x: Math.round(x), z: Math.round(z), floors: Math.max(0, Math.min(40, Math.round(+v('#fxF')) || 0)), color: col, note: v('#fxT').slice(0, 300), who: v('#fxW').slice(0, 30) }; };
  const send = async () => {
    const d = read(), toast = (t: string, k: string) => g.d.hud.toast(t, k); if (!d.floors && !d.color && !d.note) { toast('Напиши хоч щось: поверхи, колір або що не так', 'bad'); return; }
    if (API) try { const r = await fetch(API + '/api/fix', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) }); if (!r.ok) throw 0; g.ui.close(); g.ui.speak('Містобудівник', 'Записано! Перевіримо, і твій дім стане схожим на себе.', 5); return; } catch { toast('Сервер не відповідає, збережемо текстом', 'bad'); }
    const t = [`Будинок: ${d.addr}`, d.floors ? `Поверхів: ${d.floors}` : '', d.color ? `Колір: ${d.color}` : '', d.note, d.who ? `Автор: ${d.who}` : ''].filter(Boolean).join('\n'), r = await share('Caliber Airlines', t, placeLink(n, x, z)); if (r === 'copied') { toast('Опис скопійовано, надішли його авторам гри', 'rec'); g.ui.close(); } else if (r === 'shared') g.ui.close(); else if (r === 'fail') toast('Не вдалося скопіювати', 'bad');
  };
  g.ui.card(`<small>${esc(n)}</small><h2>Що виправити?</h2><div class="fix"><label>Поверхів<input id="fxF" type="number" min="1" max="40" inputmode="numeric"></label><div class="cols" role="group" aria-label="Колір стін">${COL.map(([t, c]) => `<button type="button" data-c="${t}" style="background:${c}" title="${t}" aria-label="${t}"></button>`).join('')}</div><textarea id="fxT" maxlength="300" rows="2" placeholder="Балкони, дах, вивіска, що ще не так" aria-label="Опис"></textarea><input id="fxW" maxlength="30" placeholder="Ім’я для списку авторів, якщо хочеш" aria-label="Ім’я"></div>`, [{ t: 'Надіслати', k: 'main', keep: true, on: () => void send() }, { t: 'Закрити', on: () => { } }], 'ask fixer');
  document.querySelectorAll<HTMLButtonElement>('.fix .cols button').forEach(b => { b.onclick = e => { e.stopPropagation(); col = col === b.dataset.c ? '' : b.dataset.c!; document.querySelectorAll('.fix .cols button').forEach(q => q.classList.toggle('on', (q as HTMLElement).dataset.c === col)); }; });
}
