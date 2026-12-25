// «Крок далі»: одна підказка збоку, що робити зараз. Спершу перші кроки новачка, потім розділи «Файної ночі», далі завдання дня. Торкнувся — гра веде.
import type { Game } from './Game';
import type { Jobs } from './Jobs';
import { TALE } from './story';
import { esc } from '../ui/GameHud';
import { icon } from '../ui/icons';

interface Step { k: string; i: string; n: string; /** як це зробити */ t: () => string; ok: () => boolean; go?: () => void; pay: number }
export class Path {
  private el = document.createElement('button'); private f = 0; private key = ''; private off = ''; private S: Step[]; private drive0 = 0;
  constructor(private game: Game, private jobs: Jobs, open: (tab: string) => void) {
    const g = game, s = g.save, c = g.d.ctl, B = (a: string, b: 'gas' | 'hb') => c.touch ? c.say(b) : `«${({ Space: 'Пробіл' } as Record<string, string>)[c.code(a)] || c.code(a).replace(/^Key|^Digit/, '')}»`;
    this.S = [
      { k: 'go', i: 'wheel', n: 'Проїдься 200 метрів', t: () => c.touch ? ({ 'Палець угору': 'Постав палець ліворуч і веди вгору', 'Автогаз': 'Газ тисне сам, тобі лишається кермо' } as Record<string, string>)[c.say('gas')] || 'Тримай педаль «ГАЗ»' : `Газ — ${B('gas', 'gas')} або стрілка вгору`, ok: () => s.d.km > .2, pay: 50 },
      { k: 'slide', i: 'drive', n: 'Проїдь 40 метрів боком', t: () => `Розженись, поверни й смикни ${c.touch ? '«РУЧНИК»' : B('hb', 'hb')}`, ok: () => s.d.dm > 40, pay: 100 },
      { k: 'race', i: 'cup', n: 'Закінчи перший заїзд', t: () => 'Торкнись, і стрілка доведе до старту', ok: () => !!s.flag('p_race') || Object.keys(s.d.races).length > 0, go: () => g.lead(), pay: 150 },
      { k: 'tale', i: 'phone', n: 'Відвези каву пану Зенику', t: () => 'Перша справа в телефоні', ok: () => s.flag('story') > 0, go: () => this.jobs.widget().on(), pay: 0 },
      { k: 'shop', i: 'car', n: 'Зазирни в ательє', t: () => 'Вініли й обвіс можна приміряти безкоштовно', ok: () => !!s.flag('p_shop') || !!s.d.own.length, go: () => open('car'), pay: 100 },
    ];
    g.onFinish.push(o => { if (o.done && o.race.id !== 'school') s.flag('p_race', 1); }); this.el.id = 'next'; this.el.type = 'button'; document.querySelector('#hud')!.append(this.el);
    this.el.addEventListener('click', e => { this.el.blur(); if ((e.target as HTMLElement).closest('.x')) { this.off = this.key; this.draw(null); return; } const q = this.now(); if (q?.go) { this.draw(null); q.go(); } });
    /* хто вже грав, той перші кроки пройшов: без виплат заднім числом */ for (const q of this.S) if (q.ok()) s.flag('p_' + q.k + '!', 1); this.drive0 = s.d.km;
    g.mods.push({ look: () => this.look() });
  }
  /** зайшов у розділ меню */ seen(tab: string) { if (tab === 'car' && !this.game.save.flag('p_shop')) this.game.save.flag('p_shop', 1); }
  private now(): { k: string; i: string; s: string; n: string; t: string; go?: () => void } | null {
    const L = this.S.filter(q => !this.game.save.flag('p_' + q.k + '!')), q = L[0]; if (q) return { k: q.k, i: q.i, s: `Крок ${this.S.length - L.length + 1} з ${this.S.length}`, n: q.n, t: q.t(), go: q.go };
    const T = this.jobs.next; if (T) return { k: T.id, i: 'phone', s: `Файна ніч, ${TALE.indexOf(T) + 1} з ${TALE.length}`, n: T.n, t: `Подзвонити: ${T.who}`, go: () => this.jobs.widget().on() }; return null;
  }
  private look() {
    if (++this.f % 2) return; const g = this.game, s = g.save; for (const q of this.S) if (!s.flag('p_' + q.k + '!') && q.ok()) { s.flag('p_' + q.k + '!', 1); if (q.pay) { s.pay(q.pay, 'step_' + q.k); g.coins(); g.d.hud.toast(`${q.n}: є! +${q.pay} ₴`, 'rec'); g.d.audio.chime(4); } break; }
    const n = this.now(), quiet = g.busy || g.duty || g.school.on || this.jobs.on || g.ui.open || !!g.guide.goal || !!g.races.run || g.duel.on; /* сюжет нагадує про себе не одразу, а коли трохи покатався */ const early = !!n && !this.S.some(q => q.k === n.k) && s.d.km - this.drive0 < .4; this.draw(n && !quiet && !early && this.off !== n.k ? n : null);
  }
  private draw(n: ReturnType<Path['now']>) { const k = n ? n.k + n.t : ''; if (n) this.key = n.k; if (this.el.dataset.k === k) return; this.el.dataset.k = k; this.el.classList.toggle('on', !!n); if (n) this.el.innerHTML = `${icon(n.i, 26)}<span><small>${esc(n.s)}</small><b>${esc(n.n)}</b><em>${esc(n.t)}</em></span><i class="x" aria-label="Сховати">${icon('close', 16)}</i>`; }
}
