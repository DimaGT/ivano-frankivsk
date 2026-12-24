// Акаунт, спільні рекорди й битва районів. Працює під час npm run dev, після npm run online або коли при збірці задано VITE_API_URL (адреса server/server.mjs); інакше гра нічого не надсилає й нічого про сервер не показує.
import type { Game } from '../game/Game';
import type { Btn } from '../ui/GameHud';
import { esc, num } from '../ui/GameHud';
import { show } from '../game/Races';
import { AREAS } from '../game/Explore';
import { pack, unpack } from '../game/Share';
import { track } from '../game/Stats';

declare const __DEV_API__: boolean; const SET = (import.meta.env.VITE_API_URL as string | undefined) || (__DEV_API__ ? 'same' : '');
/** адреса сервера без косої риски в кінці; same — та сама, звідки відкрито гру (так працюють npm run dev і npm run online) */ export const API = (SET === 'same' ? location.origin : SET).replace(/\/+$/, '');
interface Acc { token: string; nick: string; area: number; ver: number } const KEY = 'ca-cloud'; type Top = { top: { n: string; s: number; t: number; a: number; car: string; area: number }[]; of: number };
const CAR: Record<string, string> = { zhyg: 'Жигулі', kop: 'Копійка', dev: 'Дев’ятка', marsh: 'маршрутка' };
export class Cloud {
  acc: Acc | null = null; /** прогрес з іншого пристрою додано */ onMerge: () => void = () => { }; private el = document.createElement('div'); private busy = false; private sent = ''; private t = 0; private clubs = document.createElement('div'); private ask = false;
  constructor(private game: Game, put: (t: string, rows: HTMLElement[]) => void) {
    if (!API) return; try { const a = JSON.parse(localStorage.getItem(KEY) || 'null'); if (a && typeof a.token === 'string' && typeof a.nick === 'string') this.acc = { token: a.token, nick: a.nick, area: +a.area, ver: +a.ver || 0 }; } catch { }
    this.el.className = 'code acc'; put('Акаунт і рекорди міста', [this.el]); this.draw(); this.clubs.className = 'clubs'; document.querySelector('#areas')?.after(this.clubs); void this.club(); if (this.acc) void this.sync();
    game.mods.push({ step: dt => { if ((this.t += dt) > 60) { this.t = 0; if (this.acc) void this.sync(); } } }); document.addEventListener('visibilitychange', () => { if (document.hidden && this.acc) void this.sync(); });
    game.onFinish.push(o => { if (!o.done || o.v < 1 || game.races.guest || /^(school|lot)/.test(o.race.id)) return; if (!this.acc) { if (o.m && !this.ask && !game.save.flag('acc')) { this.ask = true; game.save.flag('acc', 1); setTimeout(() => game.d.hud.toast('Зберегти прогрес і стати в таблицю міста: меню, «Налаштування», «Акаунт»', 'big'), 5000); } return; } void this.run(o.race.id, Math.round(o.v), o.time, o.assist); });
    game.finishBtns.push(o => o.done && !/^(school|lot)/.test(o.race.id) ? [{ t: 'Рекорди міста', on: () => void this.table(o.race.id, o.race.n) }] : []);
  }
  private keep() { try { if (this.acc) localStorage.setItem(KEY, JSON.stringify(this.acc)); else localStorage.removeItem(KEY); } catch { } }
  async call<T = any>(m: string, p: string, b?: object): Promise<T> {
    const c = new AbortController(), k = setTimeout(() => c.abort(), 9000); try { const r = await fetch(API + '/api/' + p, { method: m, headers: { ...(b ? { 'Content-Type': 'application/json' } : {}), ...(this.acc ? { Authorization: 'Bearer ' + this.acc.token } : {}) }, body: b ? JSON.stringify(b) : undefined, signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }), o = await r.json().catch(() => ({})); if (r.status === 401 && this.acc && !/^(login|restore)$/.test(p)) { this.acc = null; this.keep(); this.draw('Сесія закінчилась. Увійди ще раз.'); } if (!r.ok) throw new Error(o.err || 'Сервер відповів ' + r.status); return o; } catch (e) { if (e instanceof TypeError || (e as Error).name === 'AbortError') throw new Error('Нема зв\'язку із сервером'); throw e; } finally { clearTimeout(k); }
  }
  /** надіслати прогрес; якщо на сервері новіший — спершу додати його до свого */
  async sync() {
    const a = this.acc, s = this.game.save; if (!a || this.busy) return; this.busy = true; try {
      for (let i = 0; i < 3; i++) { const raw = JSON.stringify(s.d); if (raw === this.sent) break; const r = await this.call<{ ver: number; stale?: boolean; data?: string }>('PUT', 'save', { ver: a.ver, data: await s.code() }); if (this.acc !== a) break; a.ver = r.ver; this.keep(); if (!r.stale) { this.sent = raw; break; } if (r.data && await s.load(r.data)) this.onMerge(); }
    } catch (e) { track('cloud', (e as Error).message); } finally { this.busy = false; }
  }
  private async run(race: string, s: number, t: number, a: number) {
    try { const L = this.game.races.last, g = L?.id === race ? await pack(L.g) : '', r = await this.call<{ rank: number; of: number; gave: number }>('POST', 'run', { race, s, t: Math.round(t * 10) / 10, a, car: String(this.game.garage.fit('car') || ''), g: g.length < 9000 ? g : '' }); this.game.d.hud.toast(`${r.rank}-е місце в місті з ${r.of}${r.gave && this.acc!.area >= 0 ? `. ${AREAS[this.acc!.area][0]}: +${num(r.gave)}` : ''}`, r.rank < 4 ? 'rec' : 'big'); void this.club(); } catch { /* без зв'язку заїзд лишається у власних рекордах */ }
  }
  /** таблиця заїзду; звідси ж можна поїхати за тим, хто попереду */
  async table(id: string, n: string) {
    const g = this.game; try { const T = await this.call<Top>('GET', 'top?race=' + id), my = g.save.d.races[id]?.s || 0, row = T.top.slice(0, 10).map((r, i) => `<li class="${this.acc?.nick === r.n ? 'me' : ''}"><i>${i + 1}</i><span>${esc(r.n)}${r.area >= 0 && AREAS[r.area] ? `<small>${AREAS[r.area][0]}${CAR[r.car] ? ', ' + CAR[r.car] : ''}</small>` : ''}</span><b>${show(g.races.list.find(e => e.id === id), r.s)}</b></li>`).join(''), b: Btn[] = [];
      const q = await this.call<{ n?: string; s?: number; g?: string }>('GET', `ghost?race=${id}&s=${my}`), r = g.races.list.find(e => e.id === id); if (q.g && q.n && r) { const path = await unpack(q.g); if (path) b.push({ t: `Поїхати за ${q.n}`, k: 'main', on: () => { g.challenge = { id, v: q.s!, a: 2, by: q.n!, car: 1, g: path }; g.again(r); } }); } b.push({ t: 'Закрити', on: () => { } });
      g.ui.card(`<small>Рекорди міста, гравців ${T.of}</small><h2>${esc(n)}</h2>${row ? `<ol class="top">${row}</ol>` : '<p>Тут ще ніхто не катався. Будеш першим.</p>'}`, b, 'finish'); } catch (e) { g.d.hud.toast((e as Error).message, 'bad'); }
  }
  /** битва районів: очки тижня */
  async club() {
    try { const c = await this.call<{ now: { area: number; pts: number }[]; last: { area: number; pts: number }[]; left: number }>('GET', 'clubs'), L = c.now.filter(r => AREAS[r.area]), m = L[0]?.pts || 1, w = c.last.find(r => AREAS[r.area]); this.clubs.innerHTML = `<p class="whole"><b>Битва районів</b> ще ${c.left} дн.${w ? ` Минулого тижня: ${AREAS[w.area][0]}` : ''}</p>${L.length ? `<ul>${L.slice(0, 6).map(r => `<li class="${this.acc?.area === r.area ? 'l3' : ''}"><span>${AREAS[r.area][0]}</span><i><b style="width:${(r.pts / m * 100).toFixed(1)}%"></b></i><em>${num(r.pts)}</em></li>`).join('')}</ul>` : '<p class="note">Цього тижня ще ніхто не їздив за район. Обери свій у налаштуваннях.</p>'}`; } catch { this.clubs.innerHTML = ''; }
  }
  private areaPick(on: (i: number) => void, v: number) { const s = document.createElement('select'); s.setAttribute('aria-label', 'Район'); s.innerHTML = `<option value="-1">Без району</option>${AREAS.map(([n], i) => `<option value="${i}">${n}</option>`).join('')}`; s.value = String(v); s.onchange = () => on(+s.value); return s; }
  private draw(msg = '') {
    const E = this.el, say = (t: string) => { const s = E.querySelector('.say'); if (s) s.textContent = t; }, go = async (f: () => Promise<void>) => { say('Хвилинку…'); try { await f(); } catch (e) { say((e as Error).message); } }; E.innerHTML = '';
    if (this.acc) { const a = this.acc; E.innerHTML = `<p>Ти граєш як <b>${esc(a.nick)}</b>. Прогрес зберігається сам, у таблицю йде найкращий результат.</p><div class="opt"><small>За який район граєш</small></div><button class="act" data-a="out">Вийти</button><details><summary>Видалити акаунт</summary><p>Зітреться нік, збереження на сервері й усі рекорди. Прогрес на цьому пристрої лишиться.</p><form><input type="password" placeholder="Пароль" autocomplete="current-password" aria-label="Пароль"><button class="act">Видалити</button></form></details><small class="say">${esc(msg)}</small>`; E.querySelector('.opt')!.append(this.areaPick(i => void go(async () => { await this.call('POST', 'area', { area: i }); a.area = i; this.keep(); say('Район змінено.'); void this.club(); }), a.area));
      E.querySelector<HTMLElement>('[data-a=out]')!.onclick = () => void go(async () => { await this.sync(); await this.call('POST', 'logout', {}).catch(() => { }); this.acc = null; this.keep(); this.draw('Готово. Прогрес лишився на пристрої.'); }); E.querySelector('form')!.onsubmit = e => { e.preventDefault(); const p = E.querySelector('input')!.value; void go(async () => { await this.call('DELETE', 'me', { pass: p }); this.acc = null; this.keep(); this.draw('Акаунт видалено.'); }); }; return; }
    E.innerHTML = '<p>Нік і пароль, без пошти. Прогрес піде за тобою на інший пристрій, а результати — в таблицю міста. Грати можна й без цього.</p><form><input name="nick" placeholder="Нік" maxlength="18" autocomplete="username" spellcheck="false" aria-label="Нік"><input name="pass" type="password" placeholder="Пароль, від 8 знаків" autocomplete="current-password" aria-label="Пароль"><input name="rec" placeholder="Код відновлення" autocomplete="off" spellcheck="false" aria-label="Код відновлення" hidden><button class="act" value="login">Увійти</button><button class="act" value="join">Створити</button><button class="act" value="restore">Забув пароль</button></form><small class="say"></small>'; say(msg);
    const F = E.querySelector('form')!, f = (n: string) => F.querySelector<HTMLInputElement>(`[name=${n}]`)!; let area = -1; F.insertBefore(this.areaPick(i => { area = i; }, -1), F.querySelector('button'));
    F.onsubmit = e => { e.preventDefault(); const k = (e.submitter as HTMLButtonElement)?.value || 'login', rec = f('rec'); if (k === 'restore' && rec.hidden) { rec.hidden = false; f('pass').placeholder = 'Новий пароль'; say('Введи нік, код відновлення й новий пароль, тоді натисни ще раз.'); return; } void go(async () => { const r = await this.call<{ token: string; nick: string; area: number; rec?: string }>('POST', k, { nick: f('nick').value.trim(), pass: f('pass').value, ...(k === 'join' ? { area } : {}), ...(k === 'restore' ? { rec: rec.value } : {}) }); this.acc = { token: r.token, nick: r.nick, area: r.area, ver: 0 }; this.sent = ''; this.keep(); this.game.save.flag('acc', 1); this.draw(); if (r.rec) { const p = document.createElement('p'); p.className = 'rec'; p.innerHTML = `Код відновлення <b>${r.rec}</b> Запиши або сфотографуй: пошти в нас нема, тож забутий пароль поверне лише він.`; E.prepend(p); } void this.sync(); void this.club(); }); };
  }
}
