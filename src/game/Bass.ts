// Музика з авто, яку чує вулиця: опущені вікна, перехожі притупують у такт, а сабвуфер третього рівня будить вікна, голубів і сигналізації припаркованих.
import * as THREE from 'three';
import type { Game } from './Game';
import type { People } from '../map/People';
import { prefs, setPref } from './Save';
import { H } from '../map/terrain';
import { U } from '../scene/shared';

const pick = <T,>(l: T[]) => l[Math.random() * l.length | 0];
const OUT = ['Та вимкніть ту дискотеку, діти сплять!', 'О, моя пісня! А, ні. Показалось.', 'У мене сервіз сам танцює!', 'Гучніше! Бо я на п’ятому, слів не чую.', 'Вазон уже з балкона втік. Сам.'];
interface Alarm { x: number; z: number; a: number; t: number; n: number }
export class Bass {
  private k = 0; private near: Alarm[] = []; private wait = 6; private said = -60; private T = 0; private long = 0; private s: THREE.Sprite[] = []; private f = 0; private was = 0;
  constructor(private game: Game, private people: People, private scare: (x: number, z: number) => void) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.18, 'rgba(255,190,90,.9)'); r.addColorStop(1, 'rgba(255,120,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c);
    for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: 0xff9a2a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.visible = false; s.scale.setScalar(.85); s.layers.set(1); game.d.scene.add(s); this.s.push(s); }
    this.win(!!prefs.win, false); game.mods.push({ step: dt => this.step(dt), render: (dt, on) => this.render(dt, on), key: c => { if (c !== 'Comma') return false; if (game.away) { game.d.hud.toast('Вікна опускають із салону'); return true; } this.win(!prefs.win); return true; }, reset: () => { this.near = []; this.long = 0; } });
  }
  /** скло водія й пасажира вниз або вгору */
  win(v: boolean, say = true) { setPref('win', v ? 1 : 0); this.game.d.audio.radio.win = v; if (say) { this.game.d.hud.toast(v ? 'Вікна опущено: музику чує вся вулиця' : 'Вікна піднято'); this.game.d.audio.click(.7); this.game.stereo.redraw(); } }
  get loud() { const R = this.game.d.audio.radio; return R.playing && !R.muted && prefs.vMus > .05; }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys, R = g.d.audio.radio, sub = R.sub, L = this.loud; this.T += dt; const big = L && sub > 2 && prefs.vBass > .05; this.long = L && p.speed < 4 ? this.long + dt : Math.max(0, this.long - dt * 3); this.k += ((big ? Math.min(1, this.long / 5) : 0) - this.k) * Math.min(1, dt * .8);
    /* люди поруч зупиняються й притупують, поки машина стоїть */ if (this.f++ % 20 === 0 && this.long > 2 && (prefs.win || sub > 1)) { const r = prefs.win ? 17 : 10; for (const m of this.people.around) if (!m.own && m.run <= 0 && Math.hypot(m.x - p.x, m.z - p.z) < r && m.seed * 11 % 1 < .7) { m.groove = 1.2; m.idle = Math.max(m.idle, .8); } }
    if (big && R.beat > .85 && this.was <= .85) this.scare(p.x, p.z); this.was = R.beat;
    /* сигналізації: не більше двох одразу, короткі й рідкі */ if (big && this.long > 3 && (this.wait -= dt) < 0) { this.wait = 14 + Math.random() * 16; const l = g.d.city.hoods(p.x, p.z, 2.5, 20); if (l.length && this.near.length < 2) { const q = pick(l); if (!this.near.some(a => a.x === q.x && a.z === q.z)) this.near.push({ x: q.x, z: q.z, a: q.a, t: 0, n: 0 }); } }
    for (const a of this.near) { a.t += dt; const n = Math.floor(a.t / .5); if (n > a.n && n < 15) { a.n = n; const c = g.d.follow.cam, dx = a.x - c.position.x, dz = a.z - c.position.z, D = Math.hypot(dx, dz) || 1, e = c.matrixWorld.elements; g.d.audio.beep(.5 / (1 + D / 9), (dx * e[0] + dz * e[2]) / D * .8, n % 2 > 0); } } this.near = this.near.filter(a => a.t < 7.6 && Math.hypot(a.x - p.x, a.z - p.z) < 70);
    if (big && this.long > 11 && this.T - this.said > 85 && !g.busy && !g.ui.talking && g.d.city.ray(p.x, p.z, Math.cos(p.heading), -Math.sin(p.heading), 40) < 38) { this.said = this.T; g.ui.speak('Голос із балкона', pick(OUT), 5); }
  }
  private render(dt: number, on: boolean) {
    const g = this.game, p = g.d.car.phys; U.uBas.value.set(p.x, p.z, 62, on ? this.k : 0); U.uWin.value += ((prefs.win ? 1 : 0) - U.uWin.value) * Math.min(1, dt * 2.2);
    /* після опівночі за справжнім годинником більшість спить: лишаються бари й аптеки */ const h = new Date().getHours(), late = (window as any).__late ?? (g.now() === 1 ? h < 5 ? 1 : h === 23 ? .45 : 0 : 0); U.uLate.value += (late - U.uLate.value) * Math.min(1, dt * .5);
    let i = 0; for (const a of this.near) if (a.t % 1 < .5) for (const [u, v] of [[-.72, 1.95], [.72, 1.95], [-.72, -2.0], [.72, -2.0]]) { const s = this.s[i++], S = Math.sin(a.a), C = Math.cos(a.a), x = a.x + S * v + C * u, z = a.z + C * v - S * u; s.position.set(x, .72 + H(x, z) - U.uTerB.value, z); s.visible = true; } for (; i < 8; i++) this.s[i].visible = false;
  }
}
