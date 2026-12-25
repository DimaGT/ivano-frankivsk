// Пасажир із характером: коментує їзду коротким рядком, не частіше ніж раз на 20 секунд і лише коли більше ніхто не говорить. Вимикається однією кнопкою в меню.
import type { Look } from './girlsay';
import type { Game } from './Game';
import { prefs, setPref } from './Save';
import { num } from '../ui/GameHud';

type When = 'hi' | 'drift' | 'combo' | 'hit' | 'tight' | 'home' | 'fast' | 'idle' | 'spin' | 'cops' | 'esc' | 'horn' | 'win' | 'fail' | 'ice' | 'calm' | 'back';
interface Who { n: string; /** рідна вулиця */ home: RegExp; say: Record<When, string[]> }
/** репліки персонажів; говірку має перевірити місцевий */
export const GUESTS: Who[] = [
  { n: 'Бабуся Марія', home: /Вовчинецька/, say: {
    hi: ['Слава Богу, хтось підвезе. Тільки помалу, в мене яйця.', 'Сідаю, дитино, сідаю. Пояс де тут у вас?'],
    drift: ['Йой, дитино, помалу, бо яйця поб\'ються!', 'А чого ми їдемо боком? Дорога ж рівна!', 'Матінко, я вже й сусідню вулицю бачу!', 'Я такого й на храмовий празник не бачила.'],
    combo: ['Ти або дуже добре їздиш, або дуже погано. Я ще не зрозуміла.', 'Ще трохи — і масло зіб\'ється.'],
    hit: ['Ото й омлет.', 'Мінус два яйця. Я рахую.', 'Та дивись же ж на дорогу, а не на мене!'],
    tight: ['Втягни живіт, дитино, тут вузько!', 'Я ту стіну пам\'ятаю ще білою. Не чіпай її.'],
    home: ['О, то ж моя вулиця! Привітайся, бо скажуть, що гордий.', 'Тут моя кума живе. Не дрифтуй, вона з вікна дивиться.'],
    fast: ['Куди ти так женеш? На той світ черги нема.', 'Я в твої роки пішки ходила, і нічого.'],
    idle: ['Стоїмо? То я поки вузлика перев\'яжу.', 'Може, пиріжка? З капустою. Стоїмо ж.', 'Дитино, ти вечеряв?'],
    spin: ['Ми вже тут були. Щойно.', 'Голова кругом. Чи то ми кругом?'],
    cops: ['То по тебе чи по мої яйця?', 'Скажи, що везеш бабусю в лікарню. Я застогну.'], esc: ['Гріх так тікати. Але файно.'],
    horn: ['Не дуди, люди сплять.', 'О, привіталися. Молодець.'], win: ['Казала ж сусідці: дитина здібна.'], fail: ['Нічого, дитино. Борщ теж не з першого разу вдається.'],
    ice: ['По льоду?! Та я по ньому й пішки не ходжу!', 'Свят, свят. Лід хоч міцний?'], calm: ['Ото гарно їдеш. Можеш же, як хочеш.', 'Бачиш, помалу — і всі яйця цілі.'], back: ['Ти задом їдеш, ти знаєш?'] } },
  { n: 'Інструктор', home: /Юності|Незалежності/, say: {
    hi: ['Пасок. Дзеркала. Ручник. І не смикати.', 'Почнемо з простого: їдемо прямо. Просто прямо.'],
    drift: ['Перездача. Знову перездача.', 'Це не поворот. Це заява на перездачу.', 'Кермо має дивитися туди, куди їде машина. Хоча б іноді.', 'У білеті номер сім такого варіанта немає.'],
    combo: ['Я двадцять років учу людей так не робити. І дарма: красиво.', 'Записую: ковзання кероване. Дозвіл відсутній.'],
    hit: ['Мінус п\'ять балів. І фара.', 'Стоп. Вправа «стовп» не складена.', 'Дистанція, водію. Дистанція!'],
    tight: ['Гараж складено. На швидкості. Навіщо?', 'Боковий інтервал — пів метра, а не пів сантиметра.'],
    home: ['На цій вулиці в мене всі складають іспит. Крім вас.'], fast: ['У місті п\'ятдесят. П\'ятдесят, а не «скільки піде».', 'Спідометр показує, а ви не дивитеся.'],
    idle: ['Стоїмо. Нарешті перша правильна вправа.', 'Заглохли чи думаєте?'], spin: ['Розворот у три прийоми робиться інакше.'],
    cops: ['Ось і екзаменатор приїхав.', 'Мене висадіть. Я вас не знаю.'], esc: ['Я цього не бачив. Але поворот виконано чисто.'],
    horn: ['Сигнал — лише щоб уникнути ДТП. Або привітатися з колегою.'], win: ['Складено. Нікому не кажіть, що це я вчив.'], fail: ['Наступний! А, це знову ви.'],
    ice: ['Виїзд на лід. Правила про таке мовчать. І я мовчу.'], calm: ['Рівно, спокійно, з поворотником. Ви захворіли?', 'От бачите. Так теж можна.'], back: ['Заднім ходом — лише впевнившись. Ви впевнені?'] } },
  { n: 'Племінник', home: /Набережна/, say: {
    hi: ['А дрифт буде? А скоро? А зараз?', 'Мама сказала не ганяти. Але мами тут нема!'],
    drift: ['Ще! Ще! А тепер в інший бік!', 'Вау! Я в школі розкажу — не повірять!', 'Йо-хо! Боком! Ми їдемо боком!', 'А можна я кермо потримаю? Ну трошки!'],
    combo: ['Це рекорд? Скажи, що це рекорд!', 'Ти крутіший за Дизеля! Ну, майже.'],
    hit: ['Ого! А бампер відпаде? А зараз?', 'Бах! Як у мультику!', 'Мамі не скажу. За морозиво.'],
    tight: ['Я міг стіну рукою дістати!', 'Впритул! Давай ще раз!'], home: ['Тут мій друг живе! Посигналь йому!'], fast: ['Швидше за тролейбус! Швидше за потяг!'],
    idle: ['Ну чого стоїмо-о-о?', 'Я їсти хочу. І пити. І дрифт.'], spin: ['Карусель! Давай ще!'], cops: ['Погоня! Справжня! Тисни!'], esc: ['Ми втекли! Ми найкращі!'],
    horn: ['Дай я! Дай я подуджу!'], win: ['Перемога! Я приніс тобі удачу!'], fail: ['Та нічого. Я теж математику з третього разу здав.'],
    ice: ['Лід! Крути, крути, крути!'], calm: ['А чого ми так помалу? Бабуся швидше ходить.', 'Нудно. Дрифтани хоч разок.'], back: ['Ми їдемо задом наперед! Класно!'] } },
  { n: 'Кум', home: /Пасічна/, say: {
    hi: ['О, я тут кожен двір знаю. Їдь, я покажу.', 'Сідаю на хвильку. Мені по дорозі. Майже.'],
    drift: ['Бачив? Я тебе так учив!', 'Боком коротше, я завжди казав.', 'У мене «Жигулі» так само ходили. Тільки не хотіли.'],
    combo: ['Файно! Аж вуса на бік поїхали.', 'То вже мистецтво. Треба відео знімати.'], hit: ['Нічого, в мене є знайомий рихтувальник. Дорого бере.', 'Стовп тут недавно поставили. Років двадцять.'],
    tight: ['Пролізе! Я й бусом пролазив.', 'Дзеркала підбери!'], home: ['Моя рідна вулиця! Он там мій гараж. І он там. І той теж мій.'], fast: ['Не жени, поворот проскочимо. Хоч я й не певен, який.'],
    idle: ['Стоїмо? То я розкажу, як я в Коломию їхав…', 'Може, до мене на каву? Тут п\'ять хвилин. Ну, двадцять.'], spin: ['То ти так дорогу запитуєш?'], cops: ['Спокійно, я того сержанта знаю. Він мені два рази штраф виписував.'], esc: ['Я ж казав: через двори!'],
    horn: ['Дай два рази, то наш сигнал.'], win: ['Наші перемогли! Я ж казав, що треба праворуч.'], fail: ['То траса крива. Ти ні при чому.'], ice: ['Навпростець через озеро! Чого я сам не додумався?'],
    calm: ['Гарно їдемо. Можна й про життя поговорити.', 'Тут колись яма була. Легендарна.'], back: ['Задом? Ну, теж напрямок.'] } }];
const pick = (l: string[], old: string) => { const q = l.filter(t => t !== old); return (q.length ? q : l)[Math.random() * (q.length || l.length) | 0]; };

export class Guest {
  /** місце зайняв клієнт або герой завдання: репліки чекають */ private taken = 0; private wait = 3; private old = ''; private run = 0; private near = 0; private still = 0; private calmT = 0; private spin = 0; private h = 0; private street = ''; private cops = false; private lost = 0; private f = 0; private hi = true; private row: HTMLElement; private hurry = 0;
  /** кумова «коротша» дорога */ private via: { x: number; z: number; to: { x: number; z: number; name: string }; on: boolean; t: number } | null = null; private viaT = 30; private asked = '';
  constructor(private game: Game, private police: { on: boolean; level: number }) {
    this.row = document.querySelector<HTMLElement>('#guest')!; ['Ніхто', ...GUESTS.map(g => g.n)].forEach((n, i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { setPref('guest', i); this.set(); }; this.row.append(b); }); this.set();
    game.mods.push({ step: dt => this.step(dt), reset: () => { this.via = null; game.tip('kum', ''); this.spin = 0; this.h = game.d.car.phys.heading; }, key: c => { if (c === 'KeyL' && this.via && !this.via.on) { this.go(); return true; } if (c === 'Horn') this.react('horn', .4); } });
    game.onFinish.push(o => { if (!game.duty) { this.wait = Math.min(this.wait, 1); this.react(o.done && o.m ? 'win' : 'fail', 1); } });
  }
  private get cabin() { return this.game.d.car.model.interior.cabin; }
  private set() { this.row.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', prefs.guest === i)); if (!this.taken) this.cabin.passenger(prefs.guest); this.hi = true; this.wait = 2.5; this.via = null; this.game.tip('kum', ''); }
  /** посадити когось на час завдання; 0 — повернути звичного пасажира */
  seat(k: number, col?: number) { this.taken = k; this.cabin.passenger(k || prefs.guest, col); this.cabin.paxUp = 0; if (!k) this.wait = Math.max(this.wait, 12); }
  /** компанія: перша спереду, решта на задньому дивані */ party(l: { coat: number; look: Look }[]) { this.taken = 6; this.cabin.passenger(6, l[0].coat, l); this.cabin.paxUp = 0; }
  private react(w: When, chance = 1) { const g = GUESTS[prefs.guest - 1]; if (!g || this.taken || this.wait > 0 || this.game.ui.talking || Math.random() > chance) return false; this.old = pick(g.say[w], this.old); this.game.ui.speak(g.n, this.old, 4.2); this.cabin.paxLook = 1; setTimeout(() => { this.cabin.paxLook = 0; }, 2600); this.wait = 20; return true; }
  private step(dt: number) {
    const G = this.game, p = G.d.car.phys, s = G.score, c = this.cabin, V = p.speed; this.wait -= dt; this.f++; if (!c || !prefs.guest && !this.taken) return; const me = this.taken || prefs.guest, wild = p.drifting && V > 7;
    /* руки: малий радіє, бабуся тримається за ручку вгорі */ this.hurry = wild ? this.hurry + dt : 0; c.paxUp = this.hurry > .35 && (me === 3 || me === 1 && this.hurry > .8 || me === 5 && this.hurry > 1.6 || me === 6) ? me === 3 || me === 6 ? 1 : .8 : 0; if (this.taken) return;
    if (this.hi && G.drove > 25) { if (this.react('hi')) this.hi = false; return; } if (p.impact > 3) { if (this.react('hit')) return; }
    this.spin += Math.abs(Math.atan2(Math.sin(p.heading - this.h), Math.cos(p.heading - this.h))); this.h = p.heading; if (!p.drifting) this.spin = Math.max(0, this.spin - dt * 3); if (this.spin > 8) { this.spin = 0; if (this.react('spin')) return; }
    if (s.near > this.near) { this.near = s.near; if (this.react('tight')) return; } this.near = s.near; if (s.run > 55 && this.run <= 55) { this.run = s.run; if (this.react(s.combo > 3 ? 'combo' : 'drift')) return; } this.run = s.run;
    this.still = V < .4 ? this.still + dt : 0; if (this.still > 16) { this.still = -40; this.react('idle'); return; } this.calmT = V > 6 && !p.drifting ? this.calmT + dt : 0; if (this.f % 30) return;
    if (this.police.on !== this.cops) { const w = this.cops; this.cops = this.police.on; if (this.react(w ? 'esc' : 'cops')) return; } if (G.street !== this.street) { this.street = G.street; if (GUESTS[prefs.guest - 1].home.test(this.street) && this.react('home', .7)) return; }
    if (V > 31 && this.react('fast', .5)) return; if (p.reverse && V > 5 && this.react('back', .5)) return; if (G.d.city.onIce(p.x, p.z) && V > 4 && this.react('ice', .35)) return; if (this.calmT > 45 && this.react('calm', .5)) { this.calmT = 0; return; }
    if (prefs.guest === 4) this.kum();
  }
  // ---- коротша дорога кума завжди довша ----
  private kum() {
    const G = this.game, p = G.d.car.phys, g = G.guide.goal, v = this.via; if (v) {
      v.t += .5; if (!v.on) { if (v.t > 11 || !g || G.busy) { this.via = null; G.tip('kum', ''); } return; } if (G.busy) { this.via = null; return; }
      if (Math.hypot(p.x - v.x, p.z - v.z) < 26) { this.via = null; G.goTo(v.to.x, v.to.z, v.to.name); G.save.pay(60); G.ui.speak('Кум', pick(['Бачиш, яка вулиця гарна? Ну, вийшло трохи довше. Тримай на каву.', 'Раніше тут коротше було. Місто росте. Ось тобі за терпіння.', 'Зате тепер знаєш, де що. Дякую, що покатав.'], ''), 5); G.d.hud.toast('Кум пригощає +60 ₴', 'rec'); G.d.audio.chime(3); this.wait = 22; } return;
    }
    if (!g || g.path || g.quiet || G.busy || p.speed < 4 || !G.nav || this.asked === g.name || (this.viaT -= .5) > 0) return; const D = Math.hypot(g.x - p.x, g.z - p.z); if (D < 420) return; const o = G.nav.route(p.x, p.z, g.x, g.z, p.heading); if (!o) return;
    for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, r = 220 + Math.random() * 280, n = G.nav.near((p.x + g.x) / 2 + Math.sin(a) * r, (p.z + g.z) / 2 + Math.cos(a) * r, 90); if (!n) continue; const A = G.nav.route(p.x, p.z, n.x, n.z, p.heading), B = G.nav.route(n.x, n.z, g.x, g.z); if (!A || !B) continue; const ex = A.len + B.len - o.len; if (ex < 280 || ex > 1100 || A.len < 200) continue; this.asked = g.name; this.viaT = 90; if (G.ui.talking) return; this.via = { x: n.x, z: n.z, to: { x: g.x, z: g.z, name: g.name }, on: false, t: 0 }; G.ui.speak('Кум', pick(['Стій, я знаю коротшу дорогу! Довірся мені.', 'Та не туди! Тут можна зрізати, я сто разів їздив.', 'Навігатор той дурний. Я покажу, як коротше.'], ''), 5); this.wait = 20; G.tip('kum', G.d.ctl.touch ? 'Кум знає коротшу дорогу: торкнись, щоб повірити' : 'Кум знає коротшу дорогу: L, щоб повірити', () => this.go()); return; }
    this.viaT = 20;
  }
  private go() { const v = this.via, G = this.game; if (!v || v.on) return; v.on = true; G.tip('kum', ''); G.goTo(v.x, v.z, 'Коротша дорога кума'); this.via = v; G.d.audio.click(1); }
  get text() { return prefs.guest ? `${GUESTS[prefs.guest - 1].n}, ${num(this.game.drove)}` : ''; }
}
