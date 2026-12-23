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
import { Quests } from './ui/Quests';
import { LEVELS, Traffic } from './map/Traffic';
import { Score } from './ui/Score';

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
  const audio = new GameAudio(); void audio.load();
  const [index, model]: [CityIndex, CarModel] = await Promise.all([fetch('./city/index.json').then(r => r.json()), CarModel.load()]);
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
  const xmas = [[index.xmas?.main || [-1177.5, 1246.8], 4.5, [30, .78, .82, .86], 620], [index.xmas?.pixel || [-204, 262], 1.6, [11, .8, .62, .44], 220]].map(([p, r, l, far], i) => { const [x, z] = p as [number, number], o = i ? pixelTree(x, z) : mainTree(city.props, x, z); scene.add(o); city.extraCircles.push({ x, z, r: r as number, l: l as [number, number, number, number] }); return { o, x, z, far: far as number }; });
  const car = new Car(scene, model), follow = new CameraFollow(cam), snow = new Snow(), trails = new TireTrails(), spray = new Spray(); scene.add(snow.mesh, trails.mesh, spray.mesh);
  const traffic = new Traffic(city); scene.add(traffic.root); const people = new People(city); scene.add(people.root); people.hubs = xmas.map((t, i) => ({ x: t.x, z: t.z, r: i ? 2.6 : 6.2, w: i ? 2.5 : 7, k: i ? .12 : .5 })); traffic.load().then(() => people.load(traffic.raw as any)).catch(e => console.warn('трафік', e)); traffic.onHorn = (d, big) => audio.horn(d, big); traffic.onPass = v => audio.whoosh(v);
  const controls = new Controls(document.body), hud = new HUD(index), score = new Score(); document.body.classList.toggle('touch', controls.touch);
  let drWait = 5, drTry = 0, post = null as unknown as Post, q = 'high' as Q, playing = false, spot = 0, paint = 0, hit = 0, ready = false, wantSpawn: [number, number, string] | null = null;

  let res = 1; /* динамічна роздільна здатність: 1 — повна, .55 — найнижча */ const resize = () => { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, QUALITY[q].pr) * res; r.setPixelRatio(pr); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); post?.size(w, h, pr); refl.size(w * pr, h * pr); };
  let later: (() => void) | null = null; // зміна розміру очищує полотно, тож робимо її лише перед малюванням кадру: інакше на екран потрапляє чорний
  const setQ = (n: Q) => {
    if (n !== q) { res = 1; drWait = 5; drTry = 0; } q = n; const c = QUALITY[n]; store.set('q', n); post?.dispose(); resize(); post = new Post(r, scene, cam, c.samples, c.bloom); refl.scale = c.refl || .1; U.uReflOn.value = c.refl ? 1 : 0; U.uDetail.value = c.detail;
    moon.castShadow = c.shadow > 0; r.shadowMap.enabled = c.shadow > 0; if (c.shadow) { moon.shadow.mapSize.set(c.shadow, c.shadow); moon.shadow.map?.dispose(); (moon.shadow as any).map = null; } snow.count = c.snow; trails.max = c.trails; spray.limit = c.spray; city.lodK = c.lod; traffic.max = Math.round(LEVELS[trafK][1] * c.cars); people.max = c.men; traffic.setLite(n === 'low'); city.everyLamp = c.every; city.setHalos(c.halo); lampMap.dirty = true; resize();
    scene.traverse((o: any) => { if (o.material?.isMaterial) o.material.needsUpdate = true; }); document.querySelectorAll<HTMLElement>('#gfx button').forEach(b => b.classList.toggle('on', b.dataset.q === n));
  };
  let trafK = 1; const setTraffic = (i: number) => { trafK = i; store.set('traffic', String(i)); document.querySelectorAll('#traf button').forEach((b, k) => b.classList.toggle('on', k === i)); traffic.max = Math.round(LEVELS[i][1] * QUALITY[q].cars); }; LEVELS.forEach(([n], i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => setTraffic(i); $('#traf').append(b); });
  const HINT = ['Занос тримається сам, як у попередній версії', 'Допомагає ловити авто й не дає розвернутись', 'Кут тримаєш ти: газом і кермом', 'Без допомоги: помилка — розворот'];
  const setHandling = (i: number) => { car.phys.assist = i; store.set('handling', String(i)); document.querySelectorAll('#hand button').forEach((b, k) => b.classList.toggle('on', k === i)); $('#handHint').textContent = HINT[i]; }; ASSIST.forEach((a, i) => { const b = document.createElement('button'); b.textContent = a.n; b.onclick = () => setHandling(i); $('#hand').append(b); });
  const setTrim = (i: number) => { car.model.interior.trim(i); store.set('trim', String(i)); document.querySelectorAll('#trim button').forEach((b, k) => b.classList.toggle('on', k === i)); }; TRIMS.forEach((a, i) => { const b = document.createElement('button'); b.textContent = a[0]; b.onclick = () => setTrim(i); $('#trim').append(b); });
  const setPaint = (i: number) => { paint = (i + PAINTS.length) % PAINTS.length; car.model.paint.value.set(PAINTS[paint][1]); mark(paint); store.set('paint2', String(paint)); }; const mark = hud.paintList(i => setPaint(i));

  // ---- появи ----
  /** найближча точка дороги за глобальною картою: [x, z, напрямок] */
  const nearestRoad = (x: number, z: number, name = '', cls = 9): [number, number, number] => { let b = 1e12, o: [number, number, number] = [x, z, 0]; for (const [p, k, n] of index.map) { if (k === 4 || k > cls || name && index.names[n] !== name) continue; for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = dx * dx + dz * dz; if (L < 9) continue; const t = Math.max(.1, Math.min(.9, ((x - p[i - 2]) * dx + (z - p[i - 1]) * dz) / L)), X = p[i - 2] + dx * t, Z = p[i - 1] + dz * t, d = (X - x) ** 2 + (Z - z) ** 2; if (d < b) { b = d; o = [X, Z, Math.atan2(dx, dz)]; } } } return o; };
  const quests = new Quests(index, (x, z) => nearestRoad(x, z, '', 3)); scene.add(quests.root); hud.quests = quests.marks; quests.toast = (t, k) => hud.toast(t, k); quests.chime = n => audio.chime(n);
  const spawn = (x: number, z: number, name = '', h?: number) => { let p: [number, number, number]; if (h !== undefined) { p = [x, z, h]; } else p = nearestRoad(x, z, name); car.place(...p); follow.snap(); trails.clear(); score.reset(); ready = false; traffic.reset(); people.reset(); quests.cancel(); };
  const respawn = () => { const p = car.phys, [x, z, h] = nearestRoad(p.x, p.z), d = Math.cos(h - p.heading) < 0 ? Math.PI : 0; car.place(x, z, h + d); follow.snap(); trails.clear(); score.reset(); };
  const setSpot = (i: number) => { spot = i; $('#spots').querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === i)); const [, x, z, n, h] = SPOTS[i]; spawn(x, z, n, h); };
  SPOTS.forEach(([n], i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => setSpot(i); $('#spots').append(b); });
  car.onBump = k => { follow.kick(.10 + .16 * k); audio.thump(k); };
  city.onKnock = (x, z, v) => { spray.puff(x, z, 4); audio.clang(v); follow.kick(.06 + v * .004); };
  city.onLampHit = (x, z) => { spray.puff(x, z, 12); audio.crash(5); follow.kick(.35); };

  // ---- меню ----
  const go = $<HTMLButtonElement>('#go'); const play = (v: boolean) => { if (v && !ready) return; playing = v; document.body.classList.toggle('menu', !v); follow.orbit = 0; if (v) { audio.start(); audio.inside(follow.cockpit); follow.snap(); go.blur(); } }; go.onclick = () => { if (controls.touch && innerWidth < 1100) { const d = document.documentElement; d.requestFullscreen?.().then(() => (screen.orientation as any)?.lock?.('landscape')).catch(() => { }); } play(true); }; $('#menuBtn').onclick = () => play(false); document.querySelectorAll<HTMLElement>('#gfx button').forEach(b => b.onclick = () => setQ(b.dataset.q as Q));
  const map = (v: boolean) => hud.openMap(car, v); $('#mini').onclick = () => map(true); $('#mapClose').onclick = () => map(false); hud.onTeleport = (x, z) => { const [a, b] = [Math.max(index.min[0] + 60, Math.min(index.max[0] - 60, x)), Math.max(index.min[1] + 60, Math.min(index.max[1] - 60, z))]; map(false); spawn(a, b); };
  controls.onKey = c => { if (c === 'Escape') hud.mapOpen ? map(false) : play(!playing); else if (c === 'Enter' && !playing) play(true); else if (!playing) return; else if (c === 'KeyR') respawn(); else if (c === 'KeyC') setCam((follow.mode + 1) % 4); else if (c === 'KeyV') setCam(follow.cockpit ? 0 : 3); else if (c === 'KeyM') map(!hud.mapOpen); else if (c === 'KeyN') { audio.mute(!audio.muted); hud.toast(audio.muted ? 'Звук вимкнено' : 'Звук увімкнено'); } else if (c === 'KeyT') { setTime((tod.i + 1) % TIMES.length); hud.toast(TIMES[tod.i].n); } else if (c === 'KeyH') { setHandling((car.phys.assist + 1) % ASSIST.length); hud.toast('Керованість: ' + ASSIST[car.phys.assist].n); } else if (c === 'KeyP') { setPaint(paint + 1); hud.toast(PAINTS[paint][0]); } };

  const setCam = (m: number) => { follow.mode = m; follow.snap(); audio.inside(m === 3); document.body.classList.toggle('cockpit', m === 3); };

  const blocked = (x: number, z: number, tx: number, tz: number) => { // камера не залазить у будинки
    const dx = tx - x, dz = tz - z, L = Math.hypot(dx, dz); let m = 1; for (const [ox, oz] of [[x, z], [tx, tz]]) { const o = city.obstacles(ox, oz); for (let i = 0; i < o.nSeg; i++) { const k = i * 4, ax = o.segs[k], az = o.segs[k + 1], ex = o.segs[k + 2] - ax, ez = o.segs[k + 3] - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue; const t = ((ax - x) * ez - (az - z) * ex) / den, u = ((ax - x) * dz - (az - z) * dx) / den; if (t > 0 && t < m && u > -.02 && u < 1.02) m = t; } } return Math.max(1.6, L * m - (m < 1 ? .45 : 0));
  };
  const wallDist = () => { const p = car.phys; let m = 9; const s = Math.sin(p.heading), c = Math.cos(p.heading); for (const o of [2.1, -2.3]) { const x = p.x + s * o, z = p.z + c * o, b = city.obstacles(x, z); for (let i = 0; i < b.nSeg; i++) { const k = i * 4, dx = b.segs[k + 2] - b.segs[k], dz = b.segs[k + 3] - b.segs[k + 1], t = Math.max(0, Math.min(1, ((x - b.segs[k]) * dx + (z - b.segs[k + 1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - b.segs[k] - dx * t, z - b.segs[k + 1] - dz * t)); } for (const q of b.circles) m = Math.min(m, Math.hypot(q.x - x, q.z - z) - q.r); } return m; };

  // ---- цикл ----
  let last = performance.now(), acc = 0, frame = 0, street = '', near = '', slow = 0, drT = 0, drN = 0, drHold = 3, drF = 0, drUp = 0, drBad = 0, drLow = false, idleT = 0; const md = tod.dir, G = window as any; const STEP = 1 / 60;
  const physics = () => {
    if (!playing || hud.mapOpen) { Object.assign(controls.input, { throttle: 0, brake: 0, handbrake: true, clutch: false }); controls.input.steer *= .9; } else controls.update(STEP, car.phys.speed); if (G.__auto) Object.assign(controls.input, G.__auto(car.phys));
    city.moving.length = 0; traffic.step(STEP, car.phys, cam, car.y); city.moving = traffic.circles; car.step(controls.input, city); const p = car.phys; if (p.impact > 1.2) { audio.crash(p.impact); follow.kick(p.impact / 14); hit = Math.min(1, hit + p.impact / 16); if (p.impact > 2.6) spray.sparks(p.impactX || p.x, p.impactZ || p.z, Math.min(1, p.impact / 9), p.vx, p.vz); }
    trails.update(car); if (playing) { const b = score.combo; score.step(p, STEP, street, p.drifting ? wallDist() : 9, car.surfs[2].kind !== 1); if (score.combo > b) audio.chime(score.combo); quests.step(STEP, p, score.total + score.cur); }
    if (p.x < index.min[0] + 15 || p.x > index.max[0] - 15 || p.z < index.min[1] + 15 || p.z > index.max[1] - 15) { hud.toast('Далі вже не Франківськ'); respawn(); }
    if (frame % 20 === 0 && playing) { const q = index.places.find(q => q.k !== 'f' && Math.hypot(q.x - p.x, q.z - p.z) < (q.p ? 95 : q.k ? 30 : 45)); if (q && q.n !== near) { near = q.n; hud.toast(near, 'big'); if (quests.visit(near)) hud.toast('Нове місце', 'rec'); } else if (!q) near = ''; }
  };
  // перший запуск: усі шейдери компілюються паралельно, поки видно меню, — без замороженого кадру
  let warm = 0; const warmUp = async () => {
    const old = r.getRenderTarget(); r.setRenderTarget(post.composer.renderTarget1); let p: Promise<unknown>; try { p = r.compileAsync(scene, cam); } finally { r.setRenderTarget(old); }
    await Promise.race([p, new Promise(f => setTimeout(f, 25000))]);
  };
  const tick = (now: number) => {
    requestAnimationFrame(tick); const raw = (now - last) / 1000; last = now; if (later) { const f = later; later = null; f(); } const dt = Math.min(.05, Math.max(.0001, raw)); frame++; U.uTime.value += dt; r.info.reset(); const p = car.phys;
    city.update(p.x, p.z, cam.position, dt, !ready); if (!ready && city.loading === 0 && city.chunks.size) { if (warm === 2) { ready = true; go.disabled = false; go.textContent = 'Поїхали'; } else if (!warm) { warm = 1; go.textContent = 'Готую шейдери…'; warmUp().finally(() => { warm = 2; }); } }
    if (ready) { acc += dt; let n = 0; while (acc >= STEP && n++ < 4) { physics(); acc -= STEP; } if (acc > STEP) acc = 0; }
    if (warm < 2) return; car.render(acc / STEP, dt); traffic.render(acc / STEP, cam.position); quests.render(cam.position); if (ready) { people.update(dt, p, cam, car.y); score.crowd = people.crowd; } if (!playing) { idleT += dt; follow.orbit = 2.55 + Math.sin(idleT * .12) * .5; } follow.update(car, dt, blocked, playing && controls.lookBack);
    if (!playing) { const h = car.group.rotation.y + follow.orbit, P = car.group.position; cam.position.set(P.x - Math.sin(h) * 6.6, 1.25 + P.y, P.z - Math.cos(h) * 6.6); cam.lookAt(P.x + Math.cos(h) * (innerWidth > 800 ? 1.9 : 0), .85 + P.y, P.z - Math.sin(h) * (innerWidth > 800 ? 1.9 : 0)); }
    if (G.__cam) G.__cam(cam, car); for (const t of xmas) t.o.visible = Math.hypot(t.x - cam.position.x, t.z - cam.position.z) < t.far; cam.updateMatrixWorld(); sky.mesh.position.copy(cam.position);
    if (ready && audio.update(p, car.surfs[2].kind, dt)) spray.flame(car); spray.update(car, dt); snow.update(dt, cam.position, car.group.position, car.group.rotation.y);
    lampMap.update(r, cam.position.x, cam.position.z, a => city.lights(a));
    { const t = 190 / QUALITY.high.shadow * 4, f = car.group.position, sx = Math.round((f.x + Math.sin(p.heading) * 30) / t) * t, sz = Math.round((f.z + Math.cos(p.heading) * 30) / t) * t; moon.target.position.set(sx, 0, sz); moon.position.copy(moon.target.position).addScaledVector(md, 210); }
    r.shadowMap.needsUpdate = true; if (frame % 60 === 1) tickClock();
    U.uDeck.value = car.y; if (U.uReflOn.value) { r.setClearColor(0x10131f); refl.render(r, scene, cam, car.group.position.y); }
    // далі — справжній рельєф: світ піднімає шейдер, а «пласку» камеру повертаємо на місце після кадру
    const fp = cam.position.clone(), fq = cam.quaternion.clone(); U.uTerB.value = H(car.group.position.x, car.group.position.z); U.uTerK.value = 1; if (!G.__flat) liftCamera(cam, follow.cockpit && playing ? 1 : .3); cam.updateMatrixWorld();
    const wsh = car.model.interior.glass; wsh.group.visible = follow.cockpit && playing; car.model.interior.group.visible = q === 'high' || wsh.group.visible; /* крізь тонування салон не видно */ if (wsh.group.visible) wsh.update(dt, p.speed, car.group.position);
    if (follow.cockpit && playing) { if (q !== 'low' ? frame % 2 === 0 : frame % 6 === 0) { r.shadowMap.needsUpdate = false; car.model.interior.renderMirror(r, scene, car.model.body); } if (frame % 10 === 0) { hud.nav(car.model.interior.screenCanvas, car, street); car.model.interior.screen.needsUpdate = true; } }
    hit *= Math.exp(-dt * 5); tod.update(dt); post.bloom.threshold = tod.bt; post.bloom.strength = tod.bs; const u = post.grade.uniforms; u.uExp.value = tod.exp; u.uT.value = U.uTime.value; u.uSpeed.value = THREE.MathUtils.clamp((p.speed - 16) / 34, 0, 1); u.uHit.value = hit; post.composer.render(dt); U.uTerK.value = 0; cam.position.copy(fp); cam.quaternion.copy(fq); cam.updateMatrixWorld();
    if (frame % 6 === 0) { const o = city.road(p.x, p.z); street = o && o.edge < 8 && o.name >= 0 ? index.names[o.name] : street && o && o.edge < 14 ? street : ''; } if (frame % 2 === 0) hud.update(car, score, street); if (frame % 4 === 0 && playing) hud.mini(car); hud.drawBig(car);
    // роздільна здатність сама підлаштовується під пристрій; якщо зниження не допомогло (ліміт 30 к/с від системи) — повертаємо
    if (playing && ready && !document.hidden && raw < .25) { drT += raw; drN++; if (drT > 1.4) { const f = drT / drN * 1000; drT = drN = 0; if (drTry > 0) drTry--; if (drHold > 0) drHold -= 1.4; else if (f > 19.5 && res > .56) { if (drLow && f > drF * .96 && ++drBad > 2) { res = 1; drHold = 60; drBad = 0; drLow = false; } else { if (drTry > 0) { drWait = Math.min(80, drWait * 2); drTry = 0; } /* підняли зарано — наступна спроба вдвічі пізніше */ res = Math.max(.55, res * .86); drLow = true; } drF = f; drUp = 0; later = resize; } else if (f < 17.4 && res < 1) { if (++drUp > drWait) { res = Math.min(1, res * 1.1); drUp = 0; drHold = 3; drTry = 8; drLow = false; later = resize; } } else drUp = 0; } }
    // автозниження якості, якщо довго < 28 к/с (рівні 30 — це ліміт системи при слабкій батареї, не гальма)
    if (playing && ready && !document.hidden) { slow = raw > 1 / 28 && raw < .5 ? slow + raw : Math.max(0, slow - raw * 2); if (slow > 5 && q !== 'low') { slow = 0; const n: Q = q === 'high' ? 'medium' : 'low'; later = () => setQ(n); hud.toast('Графіку знижено до ' + (n === 'low' ? 'Low' : 'Medium')); } }
  };
  addEventListener('resize', resize); const P = new URLSearchParams(location.search); setQ((P.get('q') || store.get('q') || (controls.touch ? 'low' : 'high')) as Q); setPaint(+(store.get('paint2') || 0)); setTrim(+(store.get('trim') ?? 1)); setHandling(+(P.get('hand') ?? store.get('handling') ?? 2)); setTraffic(+(P.get('traf') ?? store.get('traffic') ?? 1)); setTime(+(P.get('t') || store.get('time') || 0), true); setSpot(+(P.get('spot') || 0));
  Object.assign(G, { __game: { car, city, quests, traffic, people, setTraffic, setHandling, controls, cam, r, score, spawn, setQ, play, follow, U, scene, post, hemi, moon, tod, setTime, THREE, get res() { return res; }, get ready() { return ready; } } }); requestAnimationFrame(tick);
}
boot().catch(e => { console.error(e); const g = document.querySelector('#go')!; g.textContent = 'Не вдалося завантажити місто. Онови сторінку'; });
