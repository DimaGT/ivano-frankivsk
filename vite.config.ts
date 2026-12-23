import { defineConfig } from 'vite';
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
/** адреса сайту потрібна лише для картинки в посиланнях: месенджери не розуміють відносних шляхів. Задати: VITE_SITE_URL=https://… npm run build */
const site = (process.env.VITE_SITE_URL || './').replace(/\/?$/, '/');
/** sw.js: список усіх файлів збірки з відбитками вмісту; ядро — те, без чого гра не стартує */
let out = 'dist'; const offline = (d: string) => {
  const L: string[] = [], walk = (p: string) => { for (const f of readdirSync(d + '/' + p)) { const q = p + f; if (statSync(d + '/' + q).isDirectory()) walk(q + '/'); else if (!/^(sw\.js|og\.jpg)$|\/music\/(?!list\.json)|\.map$/.test(q)) L.push(q); } }; walk('');
  const files = Object.fromEntries(L.sort().map(q => [q, createHash('sha256').update(readFileSync(d + '/' + q)).digest('hex').slice(0, 10)])), core = L.filter(q => /^(index\.html|manifest|icon|assets\/|m3\.glb|city\/(index|signs|traffic)\.json|sound\/m3)/.test(q));
  writeFileSync(d + '/sw.js', readFileSync('tools/sw.js', 'utf8').replace('/*FILES*/{}', JSON.stringify(files)).replace('/*CORE*/[]', JSON.stringify(core))); console.log(`офлайн: ${L.length} файлів, ядро ${core.length}, ${(L.reduce((s, q) => s + statSync(d + '/' + q).size, 0) / 1e6).toFixed(1)} МБ без стиснення`);
};
export default defineConfig({ base: './', worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 1500 }, plugins: [{ name: 'site-url', transformIndexHtml: h => h.replaceAll('%SITE%', site) }, { name: 'offline', apply: 'build', configResolved: c => { out = c.build.outDir; }, /* вихідні моделі лишаються в проєкті, гравцям іде лише полегшена m3.glb (tools/glb-webp.mjs) */ closeBundle: () => { for (const f of ['2015_bmw_m3_f80.glb', '2016_bmw_m3_f80.glb']) rmSync(out + '/' + f, { force: true }); offline(out); } }] });
