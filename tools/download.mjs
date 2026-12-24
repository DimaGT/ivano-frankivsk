// Завантажує вихідні дані OSM Івано-Франківська у data/: raw.json (карта), poi_all.json (заклади й об'єкти), geo_extra.json (паркани, парковки, ЛЕП, колії).
// Без аргументів — усе; або: node tools/download.mjs raw poi geo
import fs from 'node:fs';
const raw = fs.readFileSync(new URL('./q.overpassql', import.meta.url), 'utf8'), bb = '48.898,24.675,48.949,24.7535', geoBox = /\[bbox:([^\]]+)\]/.exec(raw)?.[1] || /\((\d+\.\d+,\d+\.\d+,\d+\.\d+,\d+\.\d+)\)/.exec(raw)?.[1] || bb;
const SETS = {
  raw: ['raw.json', 1e6, raw],
  poi: ['poi_all.json', 3e5, `[out:json][timeout:90];(nwr["shop"](${bb});nwr["amenity"](${bb});nwr["tourism"](${bb});nwr["historic"](${bb});nwr["office"]["name"](${bb});nwr["craft"]["name"](${bb});nwr["healthcare"](${bb});nwr["leisure"]["name"](${bb});nwr["highway"="bus_stop"](${bb});nwr["advertising"](${bb});nwr["man_made"](${bb});nwr["barrier"~"wall|city_wall|fence"](${bb});nwr["power"="tower"](${bb}););out tags center qt;`],
  geo: ['geo_extra.json', 1e5, `[out:json][timeout:120][bbox:${geoBox}];(way[barrier~"^(fence|wall|hedge|retaining_wall|guard_rail)$"];way[power~"^(line|minor_line)$"];way[railway~"^(platform|rail|narrow_gauge|siding)$"];way[leisure~"^(bleachers|pitch|stadium|track|playground)$"];way[amenity=parking];way[natural=tree_row];node[highway=street_lamp];node[barrier~"gate|lift_gate|bollard"];node[amenity=waste_basket];node[playground];);out tags geom;`],
};
const servers = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
async function get([file, min, query]) {
  for (let attempt = 0; attempt < 5; attempt++) {
    for (const url of servers) {
      try {
        const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'drift-game-map-preprocessor/1.0' } }), t = await r.text();
        if (r.ok && t.length > min) { JSON.parse(t); fs.writeFileSync(new URL('../data/' + file, import.meta.url), t); console.log(file, (t.length / 1e6).toFixed(1), 'MB'); return true; }
        console.log(url, r.status, 'повтор…');
      } catch (e) { console.log(url, e.message); }
    }
    await new Promise(r => setTimeout(r, 15000 * (attempt + 1)));
  }
  return false;
}
let ok = true; for (const k of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SETS)) ok = await get(SETS[k]) && ok;
process.exit(ok ? 0 : 1);
