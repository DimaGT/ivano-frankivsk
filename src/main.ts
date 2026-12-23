import * as THREE from 'three';
import { TRIMS } from './car/Interior';
import { People } from './map/People';
import { U } from './scene/shared';
import { Sky } from './scene/Sky';
import { TIMES, TimeOfDay } from './scene/TimeOfDay';
import { LampMap } from './scene/LampMap';
import { Reflection } from './scene/Reflection';
import { Post } from './scene/Post';
import { ChunkManager, type CityIndex } from './map/ChunkManager';
import { signTexture, tickClock } from './map/materials';
import { H, liftCamera, setTerrain } from './map/terrain';
import { Car } from './car/Car';
import { ASSIST } from './car/DriftPhysics';
import { CameraFollow } from './car/CameraFollow';
import { CarModel, PAINTS } from './car/CarModel';
import { Snow } from './atmosphere/Snow';
import { Spray, TireTrails } from './atmosphere/TireTrails';
import { mainTree, pixelTree } from './atmosphere/ChristmasTree';
import { GameAudio } from './audio/Audio';
import { Controls } from './ui/Controls';
import { HUD } from './ui/HUD';
import { LEVELS, Traffic } from './map/Traffic';
import { Game } from './game/Game';
import { Dress } from './game/Dress';
import { Climate } from './game/Climate';
import { AREAS, Explore } from './game/Explore';
import { NewYear } from './game/NewYear';
import type { Item } from './game/Garage';
import { Meet } from './game/Meet';
import { Police } from './game/Police';
import { Events } from './game/Events';
import { Train } from './game/Train';
import { Vasyl } from './game/Vasyl';
import { Sights } from './game/Sights';
import { Party } from './game/Party';
import { prefs, setPref } from './game/Save';
import { opened, placeLink, share, type Opened } from './game/Share';
import { once, quality, track, watch } from './game/Stats';
import { Menu } from './ui/Menu';
import { searchBox } from './ui/Search';
import { Photo } from './film/Photo';
import { Replay } from './film/Replay';
import { Offline } from './ui/Offline';

type Q = 'low' | 'medium' | 'high';
const QUALITY = {
  low: { pr: 1.25, snow: 1500, shadow: 0, lod: .55, every: 2, halo: false, trails: 1200, samples: 0, bloom: false, refl: 0, detail: 0, spray: 350, cars: 14, men: 18 },
  medium: { pr: 1.25, snow: 5000, shadow: 1024, lod: 1, every: 1, halo: true, trails: 4000, samples: 2, bloom: true, refl: .33, detail: 1, spray: 800, cars: 26, men: 40 },
  high: { pr: 1.6, snow: 9000, shadow: 2048, lod: 1.5, every: 1, halo: true, trails: 9000, samples: 4, bloom: true, refl: .5, detail: 1, spray: 1300, cars: 38, men: 70 },
};
// x, z, напрямок підбирається за дорогою
// вулиці для дрифту; старти біля пам'яток (з готовим напрямком) приходять із index.json
const SPOTS: [string, number, number, string, number?][] = [['Мазепи', -330, 620, 'вулиця Гетьмана Мазепи'], ['Січових Стрільців', -110, 386, 'вулиця Січових Стрільців'], ['Озеро (лід)', -1655, 985, '', Math.atan2(-86, 89)]];

const store = { get: (k: string) => { try { return localStorage.getItem('ifd-' + k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem('ifd-' + k, v); } catch { } } };
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

async function boot() {
  watch(); const offline = new Offline(), audio = new GameAudio(), sound = audio.load(); const bar = (k: number, t: string) => { $('#go i').style.width = Math.round(k * 100) + '%'; $('#go span').textContent = t; }; bar(.03, 'Завантаження міста…');
  const link = opened(), [index, model]: [CityIndex, CarModel] = await Promise.all([fetch('./city/index.json').then(r => { if (!r.ok) throw new Error('карта ' + r.status); return r.json(); }), CarModel.load(k => bar(.05 + k * .5, 'Завантаження машини…'))]); void sound; bar(.6, 'Будуємо вулиці…');
  setTerrain(index.terrain); SPOTS.push(...index.spots.map(([n, x, z, h]) => [n, x, z, '', h] as [string, number, number, string, number]));
  const canvas = $<HTMLCanvasElement>('#view'), r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, .4, 1500), sky = new Sky(); scene.add(sky.mesh); scene.fog = new THREE.Fog(0, 1, 2); // GLSL туману підміняється у shared.ts
  signTexture();
  const hemi = new THREE.HemisphereLight(0x5f78c0, 0x2a2f4a, .62); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x8fa6ea, .62); scene.add(moon, moon.target); moon.shadow.bias = -.0012; moon.shadow.normalBias = .1; const sc = moon.shadow.camera; sc.left = sc.bottom = -95; sc.right = sc.top = 95; sc.near = 10; sc.far = 420; sc.layers.enable(1);
  const tod = new TimeOfDay(r, scene, sky, hemi, moon), setTime = (i: number, fast = false) => { store.set('time', String(i)); tod.set(i === 4 ? TimeOfDay.now() : i, fast); document.querySelectorAll('#tod button').forEach((b, k) => b.classList.toggle('on', k === i)); }; [...TIMES.map(t => t.n), 'Як зараз'].forEach((n, i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => setTime(i); $('#tod').append(b); });
  const lampMap = new LampMap(), refl = new Reflection(), city = new ChunkManager(index, lampMap); scene.add(city.root); fetch('./city/signs.json').then(r => r.json()).then(d => city.setSigns(r, d, controls.touch)).catch(e => console.warn('вивіски', e));
  // дві ялинки міста: світлова в парку ім. Шевченка й камуфляжна на Вічевому майдані (місця — tools/park.mjs)
  const xmas = [[index.xmas?.main || [-1177.5, 1246.8], 4.5, [30, .78, .82, .86], 620], [index.xmas?.pixel || [-204, 262], 1.6, [11, .8, .62, .44], 220]].map(([p, r, l, far], i) => { const [x, z] = p as [number, number], o = i ? pixelTree(x, z) : mainTree(city.props, x, z); scene.add(o); const c = { x, z, r: r as number, l: l as [number, number, number, number] }; city.extraCircles.push(c); return { o, x, z, c, far: far as number }; });
  const car = new Car(scene, model), follow = new CameraFollow(cam), snow = new Snow(20000), trails = new TireTrails(), spray = new Spray(); scene.add(snow.mesh, trails.mesh, spray.mesh); let fall = 1, ice = true; /* скільки сніжинок: якість × погода; на Low — не більше, ніж тягне телефон */ const snowN = () => Math.min(20000, Math.round(QUALITY[q].snow * (q === 'low' ? Math.min(1.35, fall) : fall)));
  const traffic = new Traffic(city); scene.add(traffic.root); const people = new People(city); scene.add(people.root); const hubs = people.hubs = xmas.map((t, i) => ({ x: t.x, z: t.z, r: i ? 2.6 : 6.2, w: i ? 2.5 : 7, k: i ? .12 : .5 })); traffic.load().then(() => { people.load(traffic.raw as any); game.load(traffic.raw as any); menuRaces(); }).catch(e => console.warn('трафік', e)); traffic.onHorn = (d, big) => audio.horn(d, big); traffic.onPass = v => audio.whoosh(v);
  const controls = new Controls(document.body, canvas), hud = new HUD(index); document.body.classList.toggle('touch', controls.touch);
  let flash = 0; /* блимання фарами: два спалахи */ let came: Opened | null = null; void link.then(o => { came = o.at || o.ch ? o : null; }); let drWait = 5, drTry = 0, post = null as unknown as Post, q = 'high' as Q, playing = false, spot = 0, paint = 0, hit = 0, ready = false, wantSpawn: [number, number, string] | null = null;

  let res = 1; /* динамічна роздільна здатність: 1 — повна, .55 — найнижча */ const resize = () => { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, QUALITY[q].pr) * res; r.setPixelRatio(pr); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); post?.size(w, h, pr); refl.size(w * pr, h * pr); };
  let later: (() => void) | null = null; // зміна розміру очищує полотно, тож робимо її лише перед малюванням кадру: інакше на екран потрапляє чорний
  const setQ = (n: Q) => {
    if (n !== q) { res = 1; drWait = 5; drTry = 0; } q = n; const c = QUALITY[n]; store.set('q', n); post?.dispose(); resize(); post = new Post(r, scene, cam, c.samples, c.bloom); refl.scale = c.refl || .1; U.uReflOn.value = c.refl ? 1 : 0; U.uDetail.value = c.detail;
    moon.castShadow = c.shadow > 0; r.shadowMap.enabled = c.shadow > 0; if (c.shadow) { moon.shadow.mapSize.set(c.shadow, c.shadow); moon.shadow.map?.dispose(); (moon.shadow as any).map = null; } snow.count = snowN(); trails.max = c.trails; spray.limit = c.spray; city.lodK = c.lod; traffic.max = Math.round(LEVELS[trafK][1] * c.cars); men = c.men; people.max = c.men; traffic.setLite(n === 'low'); game.fleet.setLite(n === 'low'); police.low = n === 'low'; dress.roof.setLite(n === 'low'); quality(n); city.everyLamp = c.every; city.setHalos(c.halo); lampMap.dirty = true; resize();
    scene.traverse((o: any) => { if (o.material?.isMaterial) o.material.needsUpdate = true; }); document.querySelectorAll<HTMLElement>('#gfx button').forEach(b => b.classList.toggle('on', b.dataset.q === n));
  };
  let men = 70, trafK = 1; const setTraffic = (i: number) => { trafK = i; store.set('traffic', String(i)); document.querySelectorAll('#traf button').forEach((b, k) => b.classList.toggle('on', k === i)); traffic.max = Math.round(LEVELS[i][1] * QUALITY[q].cars); }; LEVELS.forEach(([n], i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => setTraffic(i); $('#traf').append(b); });
  const HINT = ['Занос тримається сам, як у попередній версії', 'Допомагає ловити авто й не дає розвернутись', 'Кут тримаєш ти: газом і кермом', 'Без допомоги: помилка — розворот'];
  const setHandling = (i: number) => { car.phys.assist = i; store.set('handling', String(i)); document.querySelectorAll('#hand button').forEach((b, k) => b.classList.toggle('on', k === i)); $('#handHint').textContent = HINT[i]; }; ASSIST.forEach((a, i) => { const b = document.createElement('button'); b.textContent = a.n; b.onclick = () => setHandling(i); $('#hand').append(b); });
  const setTrim = (i: number) => { car.model.interior.trim(i); store.set('trim', String(i)); document.querySelectorAll('#trim button').forEach((b, k) => b.classList.toggle('on', k === i)); }; TRIMS.forEach((a, i) => { const b = document.createElement('button'); b.textContent = a[0]; b.onclick = () => setTrim(i); $('#trim').append(b); });
  const setPaint = (i: number) => { paint = (i + PAINTS.length) % PAINTS.length; car.model.paint.value.set(PAINTS[paint][1]); mark(paint); store.set('paint2', String(paint)); }; const mark = hud.paintList(i => setPaint(i));

  // ---- появи ----
  /** найближча точка дороги за глобальною картою: [x, z, напрямок]; edge — не ближче ніж стільки метрів до краю карти */
  const nearestRoad = (x: number, z: number, name = '', cls = 9, edge = 64): [number, number, number] => { let b = 1e12, o: [number, number, number] = [x, z, 0]; const [ax, az] = index.min, [bx, bz] = index.max; for (const [p, k, n] of index.map) { if (k === 4 || k > cls || name && index.names[n] !== name) continue; for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = dx * dx + dz * dz; if (L < 9) continue; const t = Math.max(.1, Math.min(.9, ((x - p[i - 2]) * dx + (z - p[i - 1]) * dz) / L)), X = p[i - 2] + dx * t, Z = p[i - 1] + dz * t, d = (X - x) ** 2 + (Z - z) ** 2; if (d < b && Math.min(X - ax, bx - X, Z - az, bz - Z) > edge) { b = d; o = [X, Z, Math.atan2(dx, dz)]; } } } return o; };
  /** ближче 250 м до краю авто завжди стає носом до міста */
  const inward = (x: number, z: number, h: number) => { const [ax, az] = index.min, [bx, bz] = index.max; return Math.min(x - ax, bx - x, z - az, bz - z) < 250 && Math.sin(h) * ((ax + bx) / 2 - x) + Math.cos(h) * ((az + bz) / 2 - z) < 0 ? h + Math.PI : h; };
  const spawn = (x: number, z: number, name = '', h?: number) => { let p: [number, number, number]; if (h !== undefined) { p = [x, z, h]; } else { p = nearestRoad(x, z, name); p[2] = inward(...p); } car.place(...p); follow.snap(); follow.recenter(); trails.clear(); film.clear(); ready = false; traffic.reset(); people.reset(); game.moved(); };
  const respawn = () => { const p = car.phys, [x, z, h] = nearestRoad(p.x, p.z), d = Math.cos(h - p.heading) < 0 ? Math.PI : 0; car.place(x, z, inward(x, z, h + d)); follow.snap(); follow.recenter(); trails.clear(); game.score.reset(); };
  const game = new Game({ index, city, car, hud, ctl: controls, audio, follow, scene, spawn, road: nearestRoad, setHandling: i => setHandling(i), play: v => play(v), quiet: v => traffic.quiet(v), paint: () => paint, blink: () => { flash = .42; audio.click(); } }), { score, quests } = game, menu = new Menu(controls, game.save), dress = new Dress(game, spray, trails); traffic.avoid = game.avoid; traffic.others = game.fleet.list; game.purse = () => menu.purse(game.save.d.money);
  const setSpot = (i: number) => { spot = i; $('#spots').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.i === String(i))); const [, x, z, n, h] = SPOTS[i]; spawn(x, z, n, h); };
  const menuSpots = () => { const el = $('#spots'); el.innerHTML = ''; const h = game.save.d.home; SPOTS.forEach(([n], i) => { if (!ice && i === 2) return; const b = document.createElement('button'); b.textContent = n; b.dataset.i = String(i); b.onclick = () => setSpot(i); b.classList.toggle('on', i === spot); el.append(b); }); if (h) { const b = document.createElement('button'); b.textContent = 'Додому'; b.className = 'home'; b.title = h[0]; b.onclick = () => { game.address(h[0], h[1], h[2], true, false); el.querySelectorAll('button').forEach(q => q.classList.toggle('on', q === b)); }; el.prepend(b); } };
  const menuRaces = () => { menu.races(game.races.list, r => game.recordText(r), r => { game.again(r); go.focus(); }); menuInfo(); }, menuInfo = () => { $('#progress').textContent = game.summary; menu.purse(game.save.d.money); game.garage.draw(); }; game.homeSet = menuSpots; menuSpots();
  menu.onPref = k => { controls.layout(); audio.levels(); car.phys.manual = !!prefs.gear; if (k === 'import') { explore.load(); stickers(); game.garage.applyAll(); quests.sync(); game.sync(); menuSpots(); menuRaces(); } }; car.phys.manual = !!prefs.gear;
  car.onBump = k => { follow.kick(.10 + .16 * k); audio.thump(k); controls.buzz(.3 + .5 * k, 70); };
  city.onKnock = (x, z, v) => { police.harm(.34); spray.puff(x, z, 4); audio.clang(v); follow.kick(.06 + v * .004); };
  city.onLampHit = (x, z) => { police.harm(1); spray.puff(x, z, 12); audio.crash(5); follow.kick(.35); };

  // ---- меню ----
  const go = $<HTMLButtonElement>('#go'); const play = (v: boolean) => { if (v && !ready) return; playing = v; document.body.classList.toggle('menu', !v); document.body.classList.toggle('playing', v); if (!v) { menuRaces(); explore.draw(); } else { game.garage.leave(); once('go'); offline.rest(); setTimeout(() => { if (came) { const o = came; came = null; if (game.open(o)) return; } if (!game.duty) game.welcome(); }, 900); } follow.orbit = 0; if (v) { audio.start(); audio.inside(follow.cockpit); follow.snap(); go.blur(); } audio.pause(!v); }; go.onclick = () => { if (controls.touch && innerWidth < 1100) { const d = document.documentElement; d.requestFullscreen?.().then(() => (screen.orientation as any)?.lock?.('landscape')).catch(() => { }); } play(true); }; $('#menuBtn').onclick = () => play(false); document.querySelectorAll<HTMLElement>('#gfx button').forEach(b => b.onclick = () => setQ(b.dataset.q as Q));
  const meet = new Meet(game, people, spray, () => q === 'low' ? [5, 8] : q === 'medium' ? [8, 16] : [10, 25]), vasyl = new Vasyl(game, people), sights = new Sights(game);
  // ---- поліція ----
  const police = new Police(game, traffic); meet.calm = () => !police.on; meet.onWash.push(() => police.washed());
  const train = index.train ? new Train(game, index.train) : null, events = new Events(game, people, spray, meet, train, () => q === 'low');
  // ---- пора року й погода ----
  const climate = new Climate(game, (f, o) => tod.weather(f, o)); climate.onFall = (k, rain) => { fall = k; snow.rain = rain; snow.count = snowN(); car.model.interior.glass.weather(Math.min(1.6, k), rain); };
  climate.onSeason.push((w, fest) => { ice = w; city.frozen = w; game.edge.mud = !w; game.races.freeze(w); game.sync(); /* ялинки стоять лише взимку */ for (const t of xmas) { const i = city.extraCircles.indexOf(t.c); if (fest && i < 0) city.extraCircles.push(t.c); else if (!fest && i >= 0) city.extraCircles.splice(i, 1); } people.hubs = fest ? hubs : []; people.reset(); lampMap.dirty = true; $('.sub').textContent = 'Івано-Франківськ, ' + (w ? 'зима' : fest ? 'зима без снігу' : 'рання весна'); if (!ice && spot === 2) setSpot(0); menuSpots(); menuRaces(); });
  const ny = new NewYear(game, xmas[0], () => { if (tod.i > 1) setTime(1); if (!climate.feast) { setPref('season', 0); climate.choose(); } }, v => dress.roof.setGold(v), k => { hubs[0].k = k ? .95 : .5; });
  // ---- проїдь усе місто, наліпки на двері ----
  const explore = new Explore(game), stk = { k: 'stk', t: 'Наліпка на дверях', d: 'Наліпку району дають за 25% його вулиць, на половині й у фіналі вона гарнішає.', items: [] as Item[] }, STK: Item[] = [{ v: '', n: 'Без наліпки', price: 0 }, { v: 'flag', n: 'Синьо-жовта', price: 300 }, { v: 'ifd', n: 'IF DRIFT', price: 300 }, { v: 'yoy', n: 'Йой!', price: 400 }, { v: 'bam', n: 'БАМ', price: 500 }, { v: 'vysh', n: 'Вишивка', price: 900 }];
  const stickers = () => { stk.items = [...STK, ...AREAS.flatMap(([n], i) => explore.level(i) ? [{ v: 'a' + i, n, d: ['', '25% району', '50% району', 'увесь район'][explore.level(i)], price: 0 }] : [])]; }; stickers(); game.garage.add({ t: 'Наліпки', slots: [stk] }); game.garage.on('stk', v => { const m = /^a(\d+)$/.exec(String(v)); car.model.stickers.set(String(v), m ? AREAS[+m[1]][0] : '', m ? explore.level(+m[1]) : 1); }); game.garage.applyAll(); explore.onLevel = () => { stickers(); game.garage.applyAll(); };
  menu.onTab = t => { if (t === 'city') explore.draw(); };
  const party = new Party(game, $('#party'), v => { if (playing !== v) play(v); });
  // ---- карта: дотик питає, що робити ----
  const pick = $('#mapPick'), hidePick = () => { pick.classList.remove('on'); hud.pin = null; }, map = (v: boolean) => { hidePick(); hud.openMap(car, v); }; $('#mini').onclick = () => map(true); $('#mapClose').onclick = () => map(false); hud.onMove = hidePick;
  $('#mapHint').innerHTML = controls.touch ? 'Торкнись місця на карті. Два пальці змінюють масштаб.' : 'Клацни на місце, щоб прокласти маршрут чи перенестись. Коліщатко змінює масштаб, M закриває.';
  const choose = (x: number, z: number, sx: number, sy: number, name = '') => {
    const e = 70, X = Math.max(index.min[0] + e, Math.min(index.max[0] - e, x)), Z = Math.max(index.min[1] + e, Math.min(index.max[1] - e, z)); let near: { n: string; x: number; z: number } | null = null, nd = 22 / hud.scale; for (const q of hud.quests) if (q.on && q.n) { const d = Math.hypot(q.x - x, q.z - z); if (d < nd) { nd = d; near = { n: q.n, x: q.x, z: q.z }; } } if (!near) for (const q of index.places) { const d = Math.hypot(q.x - x, q.z - z); if (d < nd) { nd = d; near = q; } }
    const [rx, rz] = nearestRoad(X, Z), t = near || { n: name || streetAt(X, Z), x: X, z: Z }; hud.pin = [t.x, t.z]; pick.innerHTML = ''; const b = document.createElement('b'), d = document.createElement('div'); b.textContent = t.n; pick.append(b, d);
    const add = (n: string, f: () => void, main = false) => { const q = document.createElement('button'); q.className = 'act' + (main ? ' main' : ''); q.textContent = n; q.onclick = f; d.append(q); }; add('Маршрут', () => { game.goTo(near ? near.x : rx, near ? near.z : rz, t.n); map(false); if (!playing) play(true); }, true); add('Перенестись', () => { map(false); spawn(t.x, t.z); }); add('Надіслати', () => void share('IF DRIFT', t.n, placeLink(t.n, t.x, t.z)).then(r => game.said(r)));
    pick.classList.add('on'); const w = pick.offsetWidth, h = pick.offsetHeight; pick.style.left = Math.max(12, Math.min(innerWidth - w - 12, sx + 14)) + 'px'; pick.style.top = Math.max(12, Math.min(innerHeight - h - 12, sy - h / 2)) + 'px';
  }; hud.onPick = (x, z, sx, sy) => { if (pick.classList.contains('on')) hidePick(); else choose(x, z, sx, sy); };
  const streetAt = (x: number, z: number) => { let b = 60, n = 'Точка на карті'; for (const [p, k, i] of index.map) { if (i < 0) continue; for (let j = 2; j < p.length; j += 2) { const dx = p[j] - p[j - 2], dz = p[j + 1] - p[j - 1], t = Math.max(0, Math.min(1, ((x - p[j - 2]) * dx + (z - p[j - 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - p[j - 2] - dx * t, z - p[j - 1] - dz * t); if (d < b) { b = d; n = index.names[i]; } } void k; } return n; };
  searchBox($('#find'), h => { game.address(h.t, h.x, h.z, h.house); if (!playing) { const w = () => ready ? play(true) : setTimeout(w, 60); w(); } }); searchBox($('#mapFind'), h => { hud.look(h.x, h.z); choose(h.x, h.z, innerWidth / 2, innerHeight / 2, h.t); });
  const sound1 = (v: boolean) => { audio.mute(!v); store.set('mute', v ? '0' : '1'); document.body.classList.toggle('mute', !v); }; if (store.get('mute') === '1') { audio.muted = true; document.body.classList.add('mute'); }
  controls.onLook = (dx, dy) => { if (photo.on) photo.look(dx, dy); else if (playing && !hud.mapOpen) follow.turn(dx, dy); }; controls.onZoom = k => { if (photo.on) photo.zoom(k); else if (playing) follow.zoom(k); }; controls.onPan = (dx, dy) => { if (photo.on) photo.pan(dx, dy); }; controls.onTap = (x, y) => { if (photo.on) photo.tap(x, y); }; controls.onShift = d => { if (playing && prefs.gear) car.phys.want = d; };
  controls.onKey = c => { if (photo.key(c) || film.key(c)) return; if (c === 'KeyK' && playing && !hud.mapOpen) { film.open(); return; } if (c === 'KeyO' && playing && !hud.mapOpen) { photo.open(!follow.cockpit); return; } if (playing && !hud.mapOpen && game.key(c)) return; if (c === 'Escape') hud.mapOpen ? map(false) : play(!playing); else if (c === 'Enter' && !playing) play(true); else if (!playing) return; else if (c === 'KeyR') { if (game.races.run && !game.races.run.go) return; respawn(); } else if (c === 'KeyC') setCam((follow.mode + 1) % 4); else if (c === 'KeyV') setCam(follow.cockpit ? 0 : 3); else if (c === 'KeyM') map(!hud.mapOpen); else if (c === 'KeyN') { sound1(audio.muted); hud.toast(audio.muted ? 'Звук вимкнено' : 'Звук увімкнено'); } else if (c === 'KeyT') { setTime((tod.i + 1) % TIMES.length); hud.toast(TIMES[tod.i].n); } else if (c === 'KeyH') { setHandling((car.phys.assist + 1) % ASSIST.length); hud.toast('Керованість: ' + ASSIST[car.phys.assist].n); } else if (c === 'KeyP') { setPaint(paint + 1); hud.toast(PAINTS[paint][0]); } };
  // згорнута вкладка мовчить і стоїть на місці
  document.addEventListener('visibilitychange', () => { audio.pause(document.hidden || !playing); last = performance.now(); acc = 0; });

  const setCam = (m: number) => { follow.mode = m; follow.snap(); audio.inside(m === 3); document.body.classList.toggle('cockpit', m === 3); };

  const blocked = (x: number, z: number, tx: number, tz: number) => { // камера не залазить у будинки
    const dx = tx - x, dz = tz - z, L = Math.hypot(dx, dz); let m = 1; for (const [ox, oz] of [[x, z], [tx, tz]]) { const o = city.obstacles(ox, oz); for (let i = 0; i < o.nSeg; i++) { const k = i * 4, ax = o.segs[k], az = o.segs[k + 1], ex = o.segs[k + 2] - ax, ez = o.segs[k + 3] - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue; const t = ((ax - x) * ez - (az - z) * ex) / den, u = ((ax - x) * dz - (az - z) * dx) / den; if (t > 0 && t < m && u > -.02 && u < 1.02) m = t; } } return Math.max(1.6, L * m - (m < 1 ? .45 : 0));
  };
  const wallDist = () => { const p = car.phys; let m = 9; const s = Math.sin(p.heading), c = Math.cos(p.heading); for (const o of [2.1, -2.3]) { const x = p.x + s * o, z = p.z + c * o, b = city.obstacles(x, z); for (let i = 0; i < b.nSeg; i++) { const k = i * 4, dx = b.segs[k + 2] - b.segs[k], dz = b.segs[k + 3] - b.segs[k + 1], t = Math.max(0, Math.min(1, ((x - b.segs[k]) * dx + (z - b.segs[k + 1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - b.segs[k] - dx * t, z - b.segs[k + 1] - dz * t)); } for (const q of b.circles) m = Math.min(m, Math.hypot(q.x - x, q.z - z) - q.r); } return m; };

  // ---- цикл ----
  let wasDr = false, rum = 0, last = performance.now(), acc = 0, frame = 0, street = '', slow = 0, drT = 0, drN = 0, drHold = 3, drF = 0, drUp = 0, drBad = 0, drLow = false, idleT = 0, fpsT = 0, fpsN = 0; const md = tod.dir, G = window as any; const STEP = 1 / 60;
  const film = new Replay({ car, fleet: game.fleet, traffic, spray, trails, audio, cam, canvas, blocked: (x, z, a, b) => blocked(x, z, a, b), size: (w, h) => { r.setPixelRatio(1); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); post.size(w, h, 1); refl.size(w, h); }, resize: () => resize(), street: () => street, low: () => q === 'low', said: (t, k) => hud.toast(t, k), photo: () => photo.open(), note: () => game.clip });
  film.onOpen = () => { game.stage(true); audio.inside(false); }; film.onClose = () => { game.stage(false); follow.snap(); follow.recenter(); audio.inside(follow.cockpit && playing); acc = 0; }; game.reel = film; /* скільки секунд є для повтору */
  const physics = () => {
    if (film.on) { film.step(); return; }
    if (hud.mapOpen) return; /* карта відкрита — гра й таймер стоять */ if (!playing) { Object.assign(controls.input, { throttle: 0, brake: 0, handbrake: true, clutch: false }); controls.input.steer *= .9; } else controls.update(STEP, car.phys.speed); if (G.__auto) Object.assign(controls.input, G.__auto(car.phys));
    city.moving.length = 0; if (playing) game.fleet.begin(); traffic.step(STEP, car.phys, cam, car.y); city.moving = traffic.circles.concat(game.fleet.circles(car.phys.x, car.phys.z)); car.step(controls.input, city); const p = car.phys; if (p.impact > 1.2) { audio.crash(p.impact); follow.kick(p.impact / 14); controls.buzz(Math.min(1, p.impact / 9), 60 + p.impact * 14); hit = Math.min(1, hit + p.impact / 16); if (p.impact > 2.6) spray.sparks(p.impactX || p.x, p.impactZ || p.z, Math.min(1, p.impact / 9), p.vx, p.vz); }
    if (playing) { /* руки чують зрив, зубці ABS-снігу й відсічку */ if (p.drifting && !wasDr) controls.buzz(.45, 90, .5); else if (p.rpm > 7150 && p.throttle > .5) controls.buzz(.35, 45, .7); else if (p.drifting && p.rearSlide > 5 && ++rum % 9 === 0) controls.buzz(Math.min(.32, p.rearSlide * .02), 70, Math.min(.5, p.rearSlide * .03)); wasDr = p.drifting; } trails.update(car); if (playing) { game.step(STEP, street, wallDist, car.surfs[2].kind !== 1); film.push(); }
  };
  // перший запуск: усі шейдери компілюються паралельно, поки видно меню, — без замороженого кадру
  let warm = 0; const warmUp = async () => {
    const old = r.getRenderTarget(); r.setRenderTarget(post.composer.renderTarget1); let p: Promise<unknown>; try { p = r.compileAsync(scene, cam); } finally { r.setRenderTarget(old); }
    await Promise.race([p, new Promise(f => setTimeout(f, 25000))]);
  };
  let menuT = 0; addEventListener('pointerdown', () => { menuT = performance.now(); });
  /** кадр світу з поточної камери: відбиття, потім справжній рельєф (світ піднімає шейдер, а «пласку» камеру повертаємо на місце після кадру) */
  const world = (out: () => void) => {
    U.uDeck.value = car.y; if (U.uReflOn.value) { r.setClearColor(0x10131f); refl.render(r, scene, cam, car.group.position.y); }
    const fp = cam.position.clone(), fq = cam.quaternion.clone(); U.uTerB.value = H(car.group.position.x, car.group.position.z); U.uTerK.value = 1; if (!G.__flat) liftCamera(cam, follow.cockpit && playing && !photo.on && !film.on ? 1 : .3); cam.updateMatrixWorld(); out(); U.uTerK.value = 0; cam.position.copy(fp); cam.quaternion.copy(fq); cam.updateMatrixWorld();
  };
  const photo = new Photo({ r, cam, car, tod, snow, spray, moon, ctl: controls, scene, q: () => q, world: out => { r.info.reset(); r.shadowMap.needsUpdate = true; car.model.interior.group.visible = true; car.model.interior.glass.group.visible = false; sky.mesh.position.copy(cam.position); lampMap.update(r, cam.position.x, cam.position.z, a => city.lights(a)); world(out); }, resize, refl: (w, h) => refl.size(w, h), street: () => street, click: () => audio.click(1.6), lod: k => { city.lodK = k ?? QUALITY[q].lod; }, snowMax: snowN, said: (t, k) => hud.toast(t, k) });
  photo.onOpen = () => { audio.pause(true); }; photo.onClose = () => { audio.pause(!playing); film.on && resize(); last = performance.now(); acc = 0; };
  const tick = (now: number) => {
    requestAnimationFrame(tick); if (photo.on) { const d = Math.min(.05, (now - last) / 1000); last = now; city.update(car.phys.x, car.phys.z, cam.position, 0, false); photo.tick(d); return; } { const lim = hud.mapOpen ? 90 : film.on ? 0 : prefs.eco || !playing && ready && now - menuT > 1500 ? 33.3 : 0; if (lim && now - last < lim - 4) return; } const raw = (now - last) / 1000; last = now; if (later) { const f = later; later = null; f(); } const dt = Math.min(.05, Math.max(.0001, raw)); frame++; U.uTime.value += dt; r.info.reset(); const p = car.phys;
    city.update(p.x, p.z, cam.position, dt, !ready); if (!ready && city.loading === 0 && city.chunks.size) { if (warm === 2) { ready = true; once('loaded'); go.disabled = false; bar(1, 'Поїхали'); } else if (!warm) { warm = 1; bar(.93, 'Готуємо картинку…'); warmUp().finally(() => { warm = 2; }); } }
    if (ready) { acc += dt; let n = 0; while (acc >= STEP && n++ < 4) { physics(); acc -= STEP; } if (acc > STEP) acc = 0; }
    if (warm < 2) return; car.render(acc / STEP, dt); { flash = Math.max(0, flash - dt); const on = flash > .28 || flash > 0 && flash < .15; car.model.u.uHead.value = on ? 3.2 : 1; car.spot.intensity = on ? 130 : 48; } traffic.render(acc / STEP, cam.position); game.fleet.render(playing ? acc / STEP : 1, dt, cam.position, spray); if (ready) { people.update(dt, p, cam, car.y); score.crowd = people.crowd; } if (!playing) { idleT += dt; follow.orbit = 2.55 + Math.sin(idleT * .12) * .5; } if (film.on) film.shoot(dt, acc / STEP); else follow.update(car, dt, blocked, playing && controls.lookBack, controls.holding || controls.padLook); game.render(dt, playing && !film.on);
    if (!playing && !film.on) { const h = car.group.rotation.y + follow.orbit, P = car.group.position; cam.position.set(P.x - Math.sin(h) * 6.6, 1.25 + P.y, P.z - Math.cos(h) * 6.6); cam.lookAt(P.x + Math.cos(h) * (innerWidth > 800 ? 1.9 : 0), .85 + P.y, P.z - Math.sin(h) * (innerWidth > 800 ? 1.9 : 0)); }
    if (G.__cam) G.__cam(cam, car); for (const t of xmas) t.o.visible = climate.feast && Math.hypot(t.x - cam.position.x, t.z - cam.position.z) < t.far; cam.updateMatrixWorld(); sky.mesh.position.copy(cam.position);
    if (ready && audio.update(p, car.surfs[2].kind, dt)) spray.flame(car); spray.update(car, dt); snow.update(dt, cam.position, car.group.position, car.group.rotation.y);
    lampMap.update(r, cam.position.x, cam.position.z, a => city.lights(a));
    { const t = 190 / QUALITY.high.shadow * 4, f = car.group.position, sx = Math.round((f.x + Math.sin(p.heading) * 30) / t) * t, sz = Math.round((f.z + Math.cos(p.heading) * 30) / t) * t; moon.target.position.set(sx, 0, sz); moon.position.copy(moon.target.position).addScaledVector(md, 210); }
    r.shadowMap.needsUpdate = true; if (frame % 60 === 1) tickClock();
    world(() => {
      const wsh = car.model.interior.glass, first = follow.cockpit && playing && !film.on; wsh.group.visible = first; car.model.interior.group.visible = q === 'high' || first; /* крізь тонування салон не видно */ if (first) wsh.update(dt, p.speed, car.group.position);
      if (first) { if (q !== 'low' ? frame % 2 === 0 : frame % 6 === 0) { r.shadowMap.needsUpdate = false; car.model.interior.renderMirror(r, scene, car.model.body); } if (frame % 10 === 0) { hud.nav(car.model.interior.screenCanvas, car, street); car.model.interior.screen.needsUpdate = true; } }
      hit *= Math.exp(-dt * 5); tod.update(dt); post.bloom.threshold = tod.bt; post.bloom.strength = tod.bs; const u = post.grade.uniforms; u.uExp.value = tod.exp; u.uT.value = U.uTime.value; u.uSpeed.value = THREE.MathUtils.clamp((p.speed - 16) / 34, 0, 1); u.uHit.value = hit; post.composer.render(dt); if (film.on) film.grab();
    });
    if (frame % 6 === 0) { const o = city.road(p.x, p.z); street = o && o.edge < 8 && o.name >= 0 ? index.names[o.name] : street && o && o.edge < 14 ? street : ''; } if (frame % 2 === 0) hud.update(car, score, street); if (frame % 4 === 0 && playing) hud.mini(car); hud.drawBig(car);
    // роздільна здатність сама підлаштовується під пристрій; якщо зниження не допомогло (ліміт 30 к/с від системи) — повертаємо
    if (playing && !film.on && ready && !document.hidden && raw < .25) { drT += raw; drN++; if (drT > 1.4) { const f = drT / drN * 1000; fpsT += drT; fpsN += drN; if (fpsT > 60) { track('fps', Math.round(fpsN / fpsT)); fpsT = -1e9; } drT = drN = 0; if (drTry > 0) drTry--; if (drHold > 0) drHold -= 1.4; else if (f > (prefs.eco ? 38 : 19.5) && res > .56) { if (drLow && f > drF * .96 && ++drBad > 2) { res = 1; drHold = 60; drBad = 0; drLow = false; } else { if (drTry > 0) { drWait = Math.min(80, drWait * 2); drTry = 0; } /* підняли зарано — наступна спроба вдвічі пізніше */ res = Math.max(.55, res * .86); drLow = true; } drF = f; drUp = 0; later = resize; } else if (f < (prefs.eco ? 35.5 : 17.4) && res < 1) { if (++drUp > drWait) { res = Math.min(1, res * 1.1); drUp = 0; drHold = 3; drTry = 8; drLow = false; later = resize; } } else drUp = 0; } }
    // автозниження якості, якщо довго < 28 к/с (рівні 30 — це ліміт системи при слабкій батареї, не гальма)
    if (playing && !film.on && ready && !document.hidden) { slow = raw > (prefs.eco ? 1 / 22 : 1 / 28) && raw < .5 ? slow + raw : Math.max(0, slow - raw * 2); if (slow > 5 && q !== 'low') { slow = 0; const n: Q = q === 'high' ? 'medium' : 'low'; later = () => setQ(n); hud.toast('Графіку знижено до ' + (n === 'low' ? 'Low' : 'Medium')); } }
  };
  addEventListener('resize', resize); const P = new URLSearchParams(location.search); setQ((P.get('q') || store.get('q') || (controls.touch ? 'low' : 'high')) as Q); setPaint(+(store.get('paint2') || 0)); setTrim(+(store.get('trim') ?? 1)); setHandling(+(P.get('hand') ?? store.get('handling') ?? 2)); setTraffic(+(P.get('traf') ?? store.get('traffic') ?? 1)); setTime(+(P.get('t') || store.get('time') || 0), true); climate.choose(true); setSpot(+(P.get('spot') || 0));
  Object.assign(G, { __game: { climate, explore, ny, xmas, police, events, train, meet, vasyl, sights, game, dress, map, party, photo, film, /** перевірки: n кроків фізики одразу */ steps: (n: number) => { for (let i = 0; i < n; i++) { frame++; physics(); if (frame % 6 === 0) { const o = city.road(car.phys.x, car.phys.z); street = o && o.edge < 8 && o.name >= 0 ? index.names[o.name] : ""; } } }, car, city, quests, traffic, people, setTraffic, setHandling, controls, cam, r, score, spawn, setQ, play, follow, U, scene, post, hemi, moon, tod, setTime, THREE, get res() { return res; }, get ready() { return ready; } } }); requestAnimationFrame(tick);
}
boot().catch(e => { console.error(e); document.querySelector('#go span')!.textContent = 'Не вдалося завантажити місто. Онови сторінку'; });
