# IF DRIFT

Дрифт на BMW M3 F80 реальними вулицями зимового Івано-Франківська. Three.js, TypeScript, Vite; карта з OpenStreetMap, рельєф із Copernicus DEM.

```
npm install
npm run dev       # гра на http://localhost:5173
npm run build     # статична збірка в dist/ (потрібен будь-який статичний хостинг, file:// не підійде)
```

Керування: WASD або стрілки, пробіл (ручник), Shift (удар зчепленням: витиснув, підняв оберти, відпустив), W+S разом на місці (бернаут), G і F (передачі в ручному режимі), R (на дорогу), C (камера), V (салон), мишка або палець (огляд), Q (погляд назад), M (карта), O (фото), K (повтор і кліп), L (блимнути фарами), E, Z, X (магнітола: далі, назад, пауза), B (сигнал), H (керованість), P (колір), N (звук), T (час доби), Esc (меню). Клавіші можна змінити в налаштуваннях. Працюють геймпад, ігрове кермо й тач.

Змінні збірки: `VITE_SITE_URL` (адреса сайту, потрібна для картинки в посиланнях), `VITE_STATS_URL` (куди слати анонімні події; без неї нічого не надсилається).

Зібрана гра працює без інтернету після першого запуску. Список файлів для цього під час збірки пише `vite.config.ts`, заготовка — `tools/sw.js`. Потрібна адреса з https.

Музика місцевих артистів: файли кладуть у `public/sound/music/`, опис — у `list.json` там само: `[{ "f": "файл.mp3", "n": "Назва", "a": "Автор", "url": "https://…", "swear": false }]`. Лише зі згодою автора.

## Оновити карту
`npm run map:download` завантажує OSM у `data/` (карта, заклади, паркани й парковки), `npm run map:terrain` рахує рельєф у `data/terrain.json` (потрібен лише раз), `npm run map:build` збирає `public/city/`.

## Впізнавані місця
Форма будівель: `src/map/landmarks.ts`. Які будинки OSM ними замінюються, що підписано на карті й звідки можна стартувати: таблиці `LM`, `PLACES`, `SHOPS`, `VIEW` у `tools/preprocess.mjs` (після змін запусти `npm run map:build`). Будівлі змодельовано за фото з Wikimedia Commons, самих фото в грі немає. Фасад «Сільпо» на Мазепи приблизний.

- `tools/passports.mjs`: церкви, університети, ТЦ. Один рядок на будівлю, ключ — id контуру в OSM.
- `tools/business.mjs`: вивіски закладів. `tools/objects.mjs`: заправки, зупинки, пам'ятники. `tools/fences.mjs`: паркани, парковки, потяги.
- `tools/park.mjs`: парк Шевченка й місця двох ялинок. Самі ялинки — `src/atmosphere/ChristmasTree.ts`.
- `tools/centre.mjs`: головні вулиці центру — дерева, ліхтарі, огородження, клумби. Деталі фасадів цих вулиць: `src/map/centre.ts`.
- `data/facades.json`: кольори фасадів звичайних будинків, визначені за фото Wikimedia Commons з адресою в назві.

- `tools/signals.mjs`: світлофори. `tools/wires.mjs`: контактна мережа, гірлянди, ЛЕП. Після `npm run map:build` запусти `node tools/audit-objects.mjs`: він знайде об'єкти на дорозі й дроти без опори.

- `tools/statues.mjs`: який пам'ятник із якої частини конструктора (`src/map/statue.ts`).
- `tools/complexes.mjs`: житлові комплекси. `tools/exits.mjs`: виїзди з міста. Адреси для пошуку й місця подарунків теж рахує `npm run map:build`.

## Гра
Усе ігрове лежить у `src/game/`. `Game.ts` збирає частини докупи; нова частина додається в `game.mods` і отримує свій крок, малювання й клавіші.

- `tracks.ts` — траси, `Races.ts` — правила й пороги, `Nav.ts` — маршрути, `Guide.ts` — стрілка.
- `Save.ts` — збереження й налаштування, `Share.ts` — посилання, `Stats.ts` — лічильник помилок.
- `Edge.ts` — краї карти, `School.ts` — школа, `Fleet.ts` — сторонні авто, `Ghost.ts` — привид.
- `Duel.ts` — парний дрифт, `Party.ts` — гра на одному телефоні, `Garage.ts` і `Dress.ts` — ательє та речі на авто.
- `Meet.ts` — вечірня зустріч на ОККО, `Vasyl.ts` — сцена на стометрівці, `Sights.ts` — картки пам'ятників.
- `Climate.ts` — пора року й погода (справжня береться з Open-Meteo, лише коли гравець обрав «Як зараз»), `NewYear.ts` — новорічна ніч, `Explore.ts` — «Проїдь усе місто».
- `Driver.ts` — водій для сторонніх авто, `Police.ts` — патрулі й зірочки, `Events.ts` — випадкові події, `Train.ts` — паровозик, `stuff.ts` — дрібний реквізит.
- `src/film/` — фото, повтор і відео. `src/audio/` — двигун, відлуння, магнітола, музика закладів.
- `tools/traffic.mjs` будує граф вулиць, `src/map/Traffic.ts` водить ним авто. Перехожі — `src/map/People.ts`, моделі авто — `src/map/carModels.ts`.

## Рельєф
Сітка 25 м. Супутниковий знімок бачить дахи й дерева, тому висоти очищені й згладжені: загальні підйоми та спуски справжні, дрібні нерівності ні.

## Налаштувати фізику
Параметри авто лежать у `params` на початку `src/car/DriftPhysics.ts`, рівні допомоги — в `ASSIST` там само; рівень 0, «Автопілот», рахує стара модель без змін. Перевірка без браузера: `node tools/sim-drift.ts 2` (кути, швидкості, радіуси; число — рівень 0–3), `node tools/tune-drift.ts` (чи втримає занос водій із людською реакцією; можна пробувати значення: `rearGrip=1.2 2.damp=3`) і `node tools/sim-collisions.ts`.

## Машина
Кузов: [2015 BMW M3 (F80)](https://sketchfab.com/3d-models/2015-bmw-m3-f80-547ab5f3b534473fbef71404bae708c5), Ddiaz Design, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (змінено колір, номери, крила, колеса, дах, дзеркала, губу, фари й вихлоп, додано спойлер і салон). Гра завантажує полегшену копію `public/m3.glb`, її робить `tools/glb-webp.mjs`. Ліцензія дозволяє лише некомерційне використання й вимагає вказувати автора. Номер і кольори: `PLATE` і `PAINTS` у `src/car/CarModel.ts`; регіон, рамка й обвіс — у `src/car/Tuning.ts`, колеса — у `src/car/Wheel.ts`.

## Звук
Двигун і постріли зроблено із записів freesound.org ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), оброблено): «BMWM3_01.wav» (ikbenraar), «Audi R8 Idling Reving Backfire» (Jonas_Jocys), «car pass by – afterfire» (klankbeeld).

© OpenStreetMap contributors, дані за ліцензією ODbL.

Рельєф: Copernicus DEM GLO-30 (змінено). © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
