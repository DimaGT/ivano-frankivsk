// Екранні елементи гри: велика стрілка, смуга до медалі, картки старту й фінішу, запитання з кнопками, репліки.
import { metres } from '../game/Guide';
import { MEDALS, type Race, type Result } from '../game/Races';
import { ASSIST } from '../car/DriftPhysics';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
export const num = (v: number) => Math.round(v).toLocaleString('uk-UA'), esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const clock = (t: number) => { t = Math.max(0, Math.ceil(t)); return (t / 60 | 0) + ':' + String(t % 60).padStart(2, '0'); };
const MC = ['#4a5570', '#d07a3c', '#cfd8e6', '#ffc24d'];
export const medal = (m: number, s = 34) => `<svg class="medal" width="${s}" height="${s}" viewBox="0 0 34 34" aria-hidden="true"><path d="M9 1h6l4 9-6 3zM25 1h-6l-4 9 6 3z" fill="${m ? '#3f74c9' : '#39435c'}"/><circle cx="17" cy="21" r="11.5" fill="${MC[m]}"/><circle cx="17" cy="21" r="8.6" fill="none" stroke="rgba(10,14,28,.35)" stroke-width="1.6"/>${m ? '<path d="m17 14.6 1.9 4 4.3.6-3.1 3 .8 4.3-3.9-2.1-3.9 2.1.8-4.3-3.1-3 4.3-.6z" fill="rgba(10,14,28,.55)"/>' : ''}</svg>`;
export interface Btn { t: string; k?: 'main' | ''; on: () => void; /** лишити картку на екрані */ keep?: boolean }

export class GameHud {
  private nav = $('#nav'); private arrow = $('#nav svg'); private navT = $('#navT'); private navD = $('#navD'); private race = $('#race'); private fill = $('#bar i'); private rT = $('#raceT'); private rV = $('#raceV'); private rN = $('#raceN'); private hint = $('#quest'); private box = $('#card'); private sub = $('#say'); private money = $('#money'); private bt: Btn[] = []; private c = new Map<string, string>(); private timer = 0; private sayT = 0; private shownRace = '';
  constructor() { for (const E of [this.box, $('#phone')]) E.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]'); if (b) { b.blur(); this.press(+b.dataset.i!); } }); }
  private set(k: string, el: HTMLElement, v: string) { if (this.c.get(k) !== v) { this.c.set(k, v); el.textContent = v; } }
  /** стрілка: кут відносно погляду, + ліворуч; null — сховати */
  arrowTo(dir: number | null, text = '', d = 0) { this.nav.classList.toggle('on', dir !== null); if (dir === null) return; this.arrow.style.transform = `perspective(130px) rotateX(38deg) rotate(${(-dir * 57.3).toFixed(1)}deg)`; this.set('n', this.navT, text); this.set('d', this.navD, metres(d)); }
  raceBar(r: Race | null, v = 0, t = 0) {
    this.race.classList.toggle('on', !!r); document.body.classList.toggle('racing', !!r); if (!r) return; if (this.shownRace !== r.id + r.th) { this.shownRace = r.id + r.th; $('#bar').querySelectorAll('b').forEach((b, i) => { b.style.left = [22, 55, 100][i] + '%'; b.innerHTML = medal(i + 1, 24); }); }
    const [a, b, c] = r.th, q = v < a ? v / a * 22 : v < b ? 22 + (v - a) / (b - a) * 33 : 55 + Math.min(1, (v - b) / (c - b)) * 45, m = r.th.filter(x => v >= x).length; this.fill.style.width = q.toFixed(1) + '%'; $('#bar').dataset.m = String(m); this.set('rv', this.rV, r.kind === 'lap' ? clock(r.limit - t) : num(v)); this.set('rn', this.rN, r.kind === 'lap' ? m ? `${MEDALS[m]} до ${clock(r.limit - r.th[m - 1] / 100)}` : 'без медалі' : m < 3 ? `${MEDALS[m + 1]} ${num(r.th[m])}` : 'золото взято'); this.set('rt', this.rT, clock(t)); this.rT.classList.toggle('low', t < 12);
  }
  tip(t: string, f?: () => void) { this.set('h', this.hint, t); this.hint.classList.toggle('on', !!t); this.hint.classList.toggle('tap', !!f); this.hint.onclick = f || null; }
  coins(v: number, d = 0) { this.money.innerHTML = `${num(v)} <i>₴</i>`; if (d) { const e = document.createElement('small'); e.textContent = (d > 0 ? '+' : '−') + num(Math.abs(d)); e.className = d > 0 ? 'up' : 'dn'; this.money.append(e); setTimeout(() => e.remove(), 1700); } }
  /** репліка персонажа внизу екрана */
  /** запис голосу: повертає тривалість, 0 — запису нема */ voice: (who: string, t: string) => number = () => 0; /** як цю репліку сказали насправді: запис своїми словами міняє й субтитр */ own: (who: string, t: string) => string = (_, t) => t;
  /** вигук глядача: v — гучність, D — метри, q — бік; false — запису нема або вже хтось говорить */ yell: (k: 'go' | 'hot' | 'hit' | 'bravo' | 'dark' | 'light', v: number, D: number, q: number) => boolean = () => false;
  speak(who: string, t: string, s = 5) { const L = this.voice(who, t); if (L) s = Math.max(s, L + .7); this.busyT = performance.now() + s * 1000; this.sub.innerHTML = `<b>${esc(who)}</b>${esc(this.own(who, t))}`; this.sub.classList.add('on'); clearTimeout(this.sayT); this.sayT = window.setTimeout(() => this.sub.classList.remove('on'), s * 1000); }
  /** на екрані вже хтось говорить */ get talking() { return performance.now() < this.busyT; } private busyT = 0;
  card(html: string, btn: Btn[] = [], cls = '', ms = 0) { this.telOff(); this.cur = -1; this.bt = btn; const side = /(^| )(start|ask)( |$)/.test(cls) && !/vasyl|carol|fixer|mid/.test(cls); /* запитання й заставки в дорозі тримаються збоку: дорогу, стрілку й педалі видно */ this.box.className = 'on ' + cls + (side ? ' side' : ''); document.body.classList.toggle('aside', side); this.box.innerHTML = html + (btn.length ? `<div class="btns">${btn.map((b, i) => `<button data-i="${i}" class="${b.k || ''}">${btn.length > 1 && !document.body.classList.contains('touch') ? `<kbd>${i + 1}</kbd>` : ''}${b.t}</button>`).join('')}</div>` : ''); document.body.classList.toggle('asking', !side && btn.length > 0 && cls !== 'lesson' && !cls.includes('vasyl') || cls === 'bass'); clearTimeout(this.timer); if (ms) this.timer = window.setTimeout(() => this.close(), ms); }
  /** екран телефона: ті самі кнопки, що й на картці, тільки малює їх Phone.ts */ private tel = $('#phone'); private cur = -1; /** телефон сховали */ onPhone: () => void = () => { }; private telOn = false;
  screen(html: string, btn: Btn[], cls: string) { this.box.className = ''; document.body.classList.remove('aside'); clearTimeout(this.timer); this.bt = btn; this.cur = -1; this.telOn = true; this.tel.className = 'on ' + cls; this.tel.querySelector('.scr')!.innerHTML = html; document.body.classList.add('asking', 'phoning'); }
  private telOff() { if (!this.telOn) return; this.telOn = false; this.tel.className = ''; document.body.classList.remove('phoning'); this.onPhone(); }
  /** геймпад: наступна чи попередня кнопка */ move(d: number) { const l = [...document.querySelectorAll<HTMLElement>((this.telOn ? '#phone' : '#card') + ' [data-i]')]; if (!l.length) return; let k = l.findIndex(e => +e.dataset.i! === this.cur); k = k < 0 ? (d > 0 ? 0 : l.length - 1) : (k + d + l.length) % l.length; this.cur = +l[k].dataset.i!; l.forEach((e, i) => e.classList.toggle('cur', i === k)); l[k].scrollIntoView({ block: 'nearest' }); }
  close() { this.box.className = ''; document.body.classList.remove('asking', 'aside'); this.bt = []; this.cur = -1; clearTimeout(this.timer); this.telOff(); }
  get open() { return this.bt.length > 0 || this.telOn; } get cls() { return this.box.className; }
  press(i: number) { const b = this.bt[i]; if (!b) return false; if (!b.keep) this.close(); b.on(); return true; }
  /** цифри 1–9 і Enter натискають кнопки картки */
  key(c: string) { if (!this.bt.length) return false; if (c === 'Enter') return this.press(this.cur >= 0 ? this.cur : Math.max(0, this.bt.findIndex(b => b.k === 'main'))); const m = /^(?:Digit|Numpad)([1-9])$/.exec(c); return m ? this.press(+m[1] - 1) : false; }
  start(r: Race, rule: [string, string], old?: { s: number; a: number }) {
    this.card(`<small>${rule[0]}, ${metres(r.path.len)}</small><h2>${esc(r.n)}</h2><p>${rule[1]}</p><div class="meds">${r.th.map((v, i) => `<span>${medal(i + 1, 30)}<b>${r.kind === 'lap' ? clock(r.limit - v / 100) : num(v)}</b></span>`).join('')}<span class="lim"><b>${clock(r.limit)}</b>на все</span></div>${old ? `<p class="old">Твій рекорд ${r.kind === 'lap' ? clock(r.limit - old.s / 100) : num(old.s)}${old.a >= 0 ? `, «${ASSIST[old.a].n}»` : ''}</p>` : ''}`, [], 'start', 3400);
  }
  finish(o: Result, btn: Btn[], extra = '') {
    const r = o.race, lap = r.kind === 'lap', pt = (v: number) => lap ? clock(r.limit - v / 100) : num(v), next = r.th.find(t => o.v < t), n = r.th.findIndex(t => o.v < t); const head = !o.done ? 'Час вийшов' : o.m ? MEDALS[o.m][0].toUpperCase() + MEDALS[o.m].slice(1) : 'Фініш';
    const why = !o.done ? 'Не встиг до фінішу, тому без медалі. Очки йдуть лише за рух уперед.' : next && lap ? `До ${['бронзи', 'срібла', 'золота'][n]} бракує ${Math.ceil((next - o.v) / 100)} с.` : next ? `До ${['бронзи', 'срібла', 'золота'][n]} бракує ${num(next - o.v)}.` : 'Кращої медалі тут немає.';
    this.card(`<div class="res">${medal(o.done ? o.m : 0, 74)}<div><small>${esc(r.n)}</small><h2>${head}</h2><p class="big">${pt(o.v)}${o.rec && o.old ? '<em>рекорд</em>' : ''}</p></div></div><p>${why}${o.money ? ` <b class="cash">+${num(o.money)} ₴</b>` : ''}</p><dl><dt>Найбільший кут</dt><dd>${Math.round(o.angle)}°</dd><dt>Найдовший занос</dt><dd>${metres(Math.max(10, o.run))}</dd><dt>Комбо зірвано</dt><dd>${o.lost ? o.lost + ' ' + (o.lost === 1 ? 'раз' : o.lost < 5 ? 'рази' : 'разів') : 'жодного разу'}</dd><dt>${o.old ? 'Попередній рекорд' : 'Керованість'}</dt><dd>${o.old ? pt(o.old.s) : ASSIST[o.assist].n}</dd></dl>${extra}`, btn, 'finish');
  }
}
