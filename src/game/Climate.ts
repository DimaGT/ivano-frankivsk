// Пора року й погода. Сніг, калюжі, туман і дощ малюють ті самі шейдери міста (uSn, uRs, uWt), тут лише вирішується, скільки чого.
// Правила: у заїзді зчеплення завжди однакове, «Автопілот» погоди не відчуває, без снігу лід на озерах тане.
import { U } from '../scene/shared';
import { prefs, setPref } from './Save';
import type { Game } from './Game';

export const SEASONS = ['Як зараз', 'Зима', 'Рання весна'], SKIES = ['Звичайна', 'Снігопад', 'Мороз', 'Туман', 'Відлига', 'Як зараз'], LIVE = 5;
/** sn — сніг на землі, rs — на дорозі, wt — волога, fall — скільки падає, rain — дощ, fog — туман, ov — хмари, grip — зчеплення асфальту */
interface Sky { sn: number; rs: number; wt: number; fall: number; rain: number; fog: number; ov: number; grip: number }
const WINTER: Sky[] = [{ sn: 1, rs: 1, wt: 1, fall: 1, rain: 0, fog: 0, ov: 0, grip: 1 }, { sn: 1, rs: 1.75, wt: .8, fall: 2.1, rain: 0, fog: 0.003, ov: 0.95, grip: .84 }, { sn: 1, rs: 1.05, wt: .55, fall: .12, rain: 0, fog: -0.0006, ov: 0, grip: .93 }, { sn: 1, rs: 1, wt: 1.05, fall: .25, rain: 0, fog: 0.0078, ov: 0.9, grip: .98 }, { sn: .8, rs: .3, wt: 1.8, fall: .8, rain: 1, fog: 0.0012, ov: 0.8, grip: .95 }];
const SPRING: Sky[] = [{ sn: .16, rs: 0, wt: .5, fall: 0, rain: 0, fog: 0, ov: 0, grip: 1 }, { sn: .5, rs: .7, wt: 1.2, fall: 1.7, rain: 0, fog: 0.003, ov: 0.95, grip: .93 }, { sn: .22, rs: .12, wt: .45, fall: 0, rain: 0, fog: -0.0006, ov: 0, grip: .97 }, { sn: .16, rs: 0, wt: .7, fall: 0, rain: 0, fog: 0.0078, ov: 0.9, grip: .99 }, { sn: .08, rs: 0, wt: 1.8, fall: .9, rain: 1, fog: 0.0012, ov: 0.8, grip: .95 }];
const API = 'https://api.open-meteo.com/v1/forecast?latitude=48.92&longitude=24.71&current=temperature_2m,weather_code,snow_depth';

export class Climate {
  /** лежить сніг: ялинки, лід і снігова каша на місці */ winter = true; /** ялинки стоять: узимку за календарем навіть без снігу */ feast = true; /** що зараз діє, номер у SKIES */ sky = 0; private cur: Sky = { ...WINTER[0] }; private to: Sky = WINTER[0]; private live: { k: number; snow: boolean; at: number } | null = null; private wet = 0; private f = 0;
  /** пора року змінилась */ onSeason: ((winter: boolean, feast: boolean) => void)[] = []; /** скільки сніжинок малювати */ onFall: (k: number, rain: number) => void = () => { }; private row: Record<string, HTMLElement> = {};
  constructor(private game: Game, private air: (fog: number, ov: number) => void) {
    for (const [k, l] of [['season', SEASONS], ['sky', SKIES]] as const) { const el = this.row[k] = document.querySelector<HTMLElement>('#' + k)!; l.forEach((n, i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { setPref(k, i); this.choose(); }; el.append(b); }); }
    game.mods.push({ step: dt => this.step(dt) });
  }
  /** чи зима за календарем: з грудня до кінця лютого */
  static winterNow(d = new Date()) { const m = d.getMonth(); return m === 11 || m < 2; }
  /** вибір із меню; fast — одразу, без переходу */
  choose(fast = false) {
    for (const k of ['season', 'sky'] as const) this.row[k].querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', prefs[k] === i)); if (prefs.sky === LIVE && (!this.live || Date.now() - this.live.at > 18e5)) void this.ask();
    const L = prefs.sky === LIVE ? this.live : null, w = prefs.season === 1 || prefs.season === 0 && (L ? L.snow : Climate.winterNow()); this.sky = prefs.sky === LIVE ? L?.k || 0 : prefs.sky; this.to = (w ? WINTER : SPRING)[this.sky]; const e = w || prefs.season === 0 && Climate.winterNow(); if (w !== this.winter || e !== this.feast || fast) { this.winter = w; this.feast = e; this.onSeason.forEach(f => f(w, e)); } if (this.sky === 1) this.cur.rs = Math.max(this.cur.rs, w ? 1.15 : .3); if (fast) { this.cur = { ...this.to }; this.apply(); }
  }
  /** справжня погода у Франківську; координати міста, а не гравця */
  private async ask() {
    try { const r = await fetch(API), j = (await r.json()).current, c = +j.weather_code, t = +j.temperature_2m; this.live = { at: Date.now(), snow: +j.snow_depth > .01, k: c === 45 || c === 48 ? 3 : c >= 71 && c <= 77 || c === 85 || c === 86 ? 1 : c >= 51 && c <= 67 || c >= 80 && c <= 82 || c >= 95 ? 4 : t < -7 ? 2 : 0 }; }
    catch (e) { console.warn('погода', e); this.live = { at: Date.now() - 15e5, snow: Climate.winterNow(), k: 0 }; this.game.d.hud.toast('Погоду не вдалося дізнатись, лишаю звичайну'); } if (prefs.sky === LIVE) this.choose();
  }
  private step(dt: number) {
    if (this.f++ % 6) return; dt *= 6; const c = this.cur as any, t = this.to as any; let ch = false; for (const k in t) { const d = t[k] - c[k]; if (!d) continue; ch = true; /* дорога біліє поволі, решта за дві секунди */ const v = k === 'rs' && d > 0 && t.rs > 1 ? dt / 170 : k === 'fog' ? dt * .004 : k === 'grip' ? dt * .02 : dt * .55; c[k] = Math.abs(d) < v ? t[k] : c[k] + Math.sign(d) * v; if (k === 'rain') c[k] = t[k]; } if (ch) this.apply();
    const G = this.game, p = G.d.car.phys, C = G.d.city; C.grip = G.races.run || p.assist === 0 ? 1 : this.cur.grip;
    /* лід розтанув: у воду можна заїхати, але далі берега не поїдеш */ if (!this.winter && !G.d.city.onDeck && C.onIce(p.x, p.z)) { this.wet += dt; if (this.wet > 1.5) { this.wet = 0; G.races.cancel(); G.home(true); G.ui.speak('Рибалка', 'Лід уже розтанув, пане. Приїжджайте взимку або з вудкою.', 6); } } else this.wet = 0;
  }
  private apply() { const c = this.cur; U.uSn.value = c.sn; U.uRs.value = c.rs; U.uWt.value = c.wt; this.air(c.fog, c.ov); this.onFall(c.fall, c.rain); }
}
