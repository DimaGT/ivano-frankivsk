// Гравець: барбершоп, одяг і хто він. Фігура стоїть біля авто в меню та радіє після фінішу; під час їзди її немає. Покупки — через те саме ательє.
import * as THREE from 'three';
import type { Game } from './Game';
import type { Events } from './Events';
import type { Item } from './Garage';
import { Hero } from '../car/Hero';
import { CLOTH, HAIR, SKIN, START, type Look } from '../car/Look';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const HAIRS: Item[] = [{ v: 'wave', n: 'Хвилясте', price: 0 }, { v: 'short', n: 'Коротка', price: 0 }, { v: 'bald', n: 'Лисина', d: 'аеродинаміка', price: 0 }, { v: 'fade', n: 'Фейд', price: 250 }, { v: 'side', n: 'Чуб набік', price: 250 }, { v: 'curl', n: 'Кучері', price: 350 }, { v: 'tail', n: 'Хвіст', price: 300 }, { v: 'long', n: 'Довге', price: 0 }, { v: 'osel', n: 'Оселедець', d: 'козацький', price: 900 }];
const BEARDS: Item[] = [{ v: 'full', n: 'Повна', price: 0 }, { v: '', n: 'Гладенько', price: 0 }, { v: 'stub', n: 'Щетина', price: 100 }, { v: 'stash', n: 'Вуса', price: 200 }, { v: 'short', n: 'Коротка', price: 250 }, { v: 'kozak', n: 'Козацькі вуса', price: 700 }];
const TOPS: Item[] = [{ v: 'shirt', n: 'Сорочка', d: 'у рубчик', price: 0 }, { v: 'puff', n: 'Пуховик', price: 0 }, { v: 'hood', n: 'Худі', price: 500 }, { v: 'bomb', n: 'Бомбер', price: 1100 }, { v: 'vysh', n: 'Вишиванка', d: 'під розстебнутою курткою', price: 1600 }, { v: 'kept', n: 'Кептар', d: 'гуцульський', price: 2200 }];
const HATS: Item[] = [{ v: 'cap', n: 'Кепка', d: 'потерта', price: 0 }, { v: 'beanie', n: 'Шапка', price: 0 }, { v: '', n: 'Без шапки', d: 'бабуся бачить', price: 0 }, { v: 'krys', n: 'Крисаня', d: 'з пір’їною', price: 1500 }];
const SPECS: Item[] = [{ v: '', n: 'Без окулярів', price: 0 }, { v: 'round', n: 'Круглі', price: 400 }, { v: 'sun', n: 'Темні', price: 600 }];
const GLOVES: Item[] = [{ v: '', n: 'Без рукавиць', price: 0 }, { v: 'race', n: 'Гоночні', price: 800 }, { v: 'knit', n: 'В’язані', price: 0, lock: 'бабуся Марія за цілі яйця' }];
/** де стати біля авто: x — ліворуч, z — уперед; для широкого й вузького екрана */
const WIDE = [[.35, 2.8], [-1.75, -.6], [1.75, .5], [-1, -3.1]], TALL = [[-1.6, .3], [1.6, .3], [.2, 3], [.2, -3.1]];

export class Style {
  hero = new Hero(); private menu = false; private f = 0; private yaw = 0; private won = 0; /** що одягнуто: руки в салоні беруть звідси */ onLook: (l: Look) => void = () => { }; look: Look = { ...START }; private eye = new THREE.Vector3();
  constructor(private game: Game, private events: Events, /** подробиці фігури для цього пристрою */ private det: () => number = () => .8) {
    const G = game.garage, chips = (k: string, l: [string, string][], def: number) => { const g = document.createElement('div'); g.className = 'more'; const s = document.createElement('div'); s.className = 'seg chips'; l.forEach(([n, c], i) => { const b = document.createElement('button'); b.innerHTML = `<i style="background:${c}"></i>`; b.title = n; b.setAttribute('aria-label', n); b.className = G.get(k, def) === i ? 'on' : ''; b.onclick = () => { G.set(k, i); G.draw(); }; s.append(b); }); g.append(s); return g; };
    G.add({ t: 'Гравець', view: 'man', d: 'Стоїть біля машини, а його руки видно за кермом.', slots: [{ k: 'pShe', t: 'Хто за кермом', items: [{ v: 0, n: 'Хлопець', price: 0 }, { v: 1, n: 'Дівчина', price: 0 }], more: () => chips('pSkin', SKIN.map((c, i) => ['Відтінок ' + (i + 1), hex(c)]), START.skin) }] },
      { t: 'Барбершоп', view: 'face', slots: [{ k: 'pHair', t: 'Зачіска', items: HAIRS, more: () => chips('pHairC', HAIR.map(([c, n]) => [n, hex(c)]), START.hairC) }, { k: 'pBeard', t: 'Борода', items: BEARDS }] },
      { t: 'Одяг', view: 'man', slots: [{ k: 'pTop', t: 'Верх', items: TOPS, more: () => chips('pTopC', CLOTH.map(([c, n]) => [n, hex(c)]), START.topC) }, { k: 'pHat', t: 'Голова', items: HATS, view: 'face' }, { k: 'pSpecs', t: 'Окуляри', items: SPECS, view: 'face' }, { k: 'pGlove', t: 'Рукавиці', items: GLOVES }] });
    const i = G.order.indexOf('Фарба'); G.order.splice(i < 0 ? 0 : i, 0, 'Гравець', 'Барбершоп', 'Одяг'); const wear = () => { this.look = { she: +G.val('pShe'), skin: G.get('pSkin', START.skin), hair: String(G.val('pHair')), hairC: G.get('pHairC', START.hairC), beard: String(G.val('pBeard')), top: String(G.val('pTop')), topC: G.get('pTopC', START.topC), hat: String(G.val('pHat')), specs: String(G.val('pSpecs')), glove: String(G.val('pGlove')) }; if (this.menu || this.won) this.dress(); this.onLook(this.look); };
    for (const k of ['pShe', 'pSkin', 'pHair', 'pHairC', 'pBeard', 'pTop', 'pTopC', 'pHat', 'pSpecs', 'pGlove']) G.on(k, () => { if (!this.f) { this.f = 1; queueMicrotask(() => { this.f = 0; wear(); }); } });
    G.on('pShe', v => { /* перше перемикання: дівчині свій початковий вигляд, хлопцеві — свій; що гравець вибрав сам, не чіпаємо */ const f = game.save.d.fit, W: [string, string][] = [['pHair', 'long'], ['pTop', 'puff'], ['pHat', 'beanie']]; for (const [k, d] of W) { if (+v && f[k] === undefined) f[k] = d; else if (!+v && f[k] === d && f.pAuto) delete f[k]; } if (+v) { if (!f.pAuto) f.pAuto = 1; } else delete f.pAuto; });
    game.mods.push({ step: () => this.step(), reset: () => { this.n = 0; } }); game.d.scene.add(this.hero.root); game.onFinish.push(o => { if (o.race.id === 'school' || game.duty) return; this.won = .01; this.hero.mood = o.done && o.m ? 'win' : 'meh'; });
  }
  /** перукарні з карти: поруч зачіска й борода дешевші */
  private hair: [number, number][] | null = null; private asked = false; private n = 0; private near = false;
  private step() {
    if (this.n++ % 30) return; const g = this.game, p = g.d.car.phys, still = p.speed < .8 && !g.busy; if (!this.hair) { if (still && g.drove > 25 && !this.asked) { this.asked = true; void fetch('city/barbers.json').then(r => r.json()).then(l => { this.hair = l; }).catch(() => { this.asked = false; }); } return; }
    let d = 1e9; for (const [x, z] of this.hair) d = Math.min(d, Math.hypot(x - p.x, z - p.z)); const on = d < 20 && still; if (on === this.near) return; this.near = on; g.garage.sale = on ? { pHair: .2, pBeard: .2 } : {};
    g.tip('barb', on ? 'Перукарня поруч: зачіска й борода −20%' : '', () => { g.d.play(false); g.garage.go('Барбершоп'); });
  }
  private dress() { this.hero.detail = this.det(); this.hero.dress(this.look); }
  /** вільне місце біля авто */
  private stand(spots: number[][], face: number) {
    const p = this.game.d.car.phys, s = Math.sin(p.heading), c = Math.cos(p.heading); const far = Math.max(0, this.game.d.car.model.geo.far); for (const [a0, b0] of spots) { const a = a0 + Math.sign(a0) * far * .16, b = b0 + Math.sign(b0) * far * .42, x = p.x + c * a + s * b, z = p.z - s * a + c * b; if (!this.events.free(x, z, .5)) continue; this.dress(); this.hero.root.position.set(x, 0, z); this.yaw = face; this.hero.root.rotation.y = p.heading + face; this.hero.root.visible = true; return true; } this.hero.root.visible = false; return false;
  }
  /** меню відкрили або закрили; авто стоїть — фігура поруч */
  show(v: boolean) { this.menu = v; this.won = 0; this.hero.mood = 'idle'; if (!v) { this.hero.root.visible = false; return; } const w = innerWidth > innerHeight * 1.15; if (this.game.d.car.phys.speed < 1) this.stand(w ? WIDE : TALL, w ? -.75 : -.62); else this.hero.root.visible = false; }
  /** фігура є, і її можна роздивитись */ get on() { return this.menu && this.hero.root.visible; }
  /** ракурс для барбершопу й одягу; w — меню ліворуч */
  cam(cam: THREE.PerspectiveCamera, w: number, t: number, k: number) { const face = this.game.garage.view === 'face'; this.hero.key0.value += ((face ? .34 : .24) - this.hero.key0.value) * k; const R = this.hero.root, a = R.rotation.y + Math.sin(t * .35) * (face ? .35 : .5), D = face ? 2.1 : 5.2, y = face ? 1.66 : 1.12, s = w * D * (face ? .125 : .16), lk = this.look.she ? .95 : 1; const x = R.position.x + Math.sin(a) * D, z = R.position.z + Math.cos(a) * D; this.eye.set(x, y * lk + (face ? 0 : .12) + this.game.d.car.y, z); if (cam.near !== .3 || cam.fov !== 27) { cam.near = .3; cam.fov = 27; cam.updateProjectionMatrix(); cam.position.copy(this.eye); } cam.position.lerp(this.eye, k); const q = Math.atan2(cam.position.x - R.position.x, cam.position.z - R.position.z); cam.lookAt(R.position.x - Math.cos(q) * s, (face ? 1.63 : .98) * lk + this.game.d.car.y, R.position.z + Math.sin(q) * s); }
  render(dt: number, cam: THREE.Vector3) {
    const p = this.game.d.car.phys; if (this.won && !this.menu) { this.won += dt; if (!this.hero.root.visible && p.speed < 1 && this.won < 20 && this.won > .4) { if (!this.game.d.follow.cockpit) this.stand([[2.1, 1.2], [-2.1, 1.2], [1.8, 3], [-1.8, 3]], Math.PI + .35); else this.won = 0; } if (this.hero.root.visible && (p.speed > 1.5 || this.won > 40)) { this.hero.root.visible = false; this.won = 0; this.hero.mood = 'idle'; } if (this.won > 6 && this.hero.mood !== 'idle' && this.hero.root.visible) this.hero.mood = 'idle'; }
    this.hero.update(dt, cam);
  }
}
