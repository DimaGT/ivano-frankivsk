import { defineConfig, type ViteDevServer } from 'vite';
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
/** адреса сайту потрібна лише для картинки в посиланнях: месенджери не розуміють відносних шляхів. Задати: VITE_SITE_URL=https://… npm run build */
const site = (process.env.VITE_SITE_URL || './').replace(/\/?$/, '/');
/** sw.js: список усіх файлів збірки з відбитками вмісту; ядро — те, без чого гра не стартує */
let out = 'dist'; const offline = (d: string) => {
  const L: string[] = [], walk = (p: string) => { for (const f of readdirSync(d + '/' + p)) { const q = p + f; if (statSync(d + '/' + q).isDirectory()) walk(q + '/'); else if (!/^(sw\.js|og\.jpg)$|\/(music|voice)\/(?!list\.json)|\.map$/.test(q)) L.push(q); } }; walk('');
  const files = Object.fromEntries(L.sort().map(q => [q, createHash('sha256').update(readFileSync(d + '/' + q)).digest('hex').slice(0, 10)])), core = L.filter(q => /^(index\.html|manifest|icon|assets\/|m3\.glb|city\/(index|signs|traffic)\.json|sound\/m3)/.test(q));
  writeFileSync(d + '/sw.js', readFileSync('tools/sw.js', 'utf8').replace('/*FILES*/{}', JSON.stringify(files)).replace('/*CORE*/[]', JSON.stringify(core))); console.log(`офлайн: ${L.length} файлів, ядро ${core.length}, ${(L.reduce((s, q) => s + statSync(d + '/' + q).size, 0) / 1e6).toFixed(1)} МБ без стиснення`);
};
/** студія запису реплік (tools/golos.html), лише під час розробки й лише з цього комп'ютера: приймає WAV, стискає в m4a і дописує list.json */
const golos = (q: IncomingMessage, r: ServerResponse) => {
  const D = 'public/sound/voice/', end = (c: number, t: string) => { r.statusCode = c; r.setHeader('content-type', 'text/plain; charset=utf-8'); r.end(t); }, host = q.headers.host || '', u = new URL(q.url || '/', 'http://x'), k = u.searchParams.get('k') || '', L = +(u.searchParams.get('L') || 0), own = (u.searchParams.get('t') || '').slice(0, 400);
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) || q.headers.origin !== 'http://' + host) return end(403, 'Лише з цього комп’ютера'); if (!/^[a-z0-9]{1,8}$/.test(k)) return end(400, 'Хибний ключ');
  const save = (f: (l: Record<string, unknown>) => void) => { const l = JSON.parse(readFileSync(D + 'list.json', 'utf8')); f(l); writeFileSync(D + 'list.json', JSON.stringify(l, null, 1) + '\n'); };
  if (q.method === 'DELETE') { try { rmSync(D + k + '.m4a', { force: true }); save(l => { delete l[k]; }); return end(200, 'ok'); } catch (e) { return end(500, String(e)); } } if (q.method !== 'POST') return end(405, '');
  const B: Buffer[] = []; let n = 0; q.on('data', (b: Buffer) => { n += b.length; if (n < 12e6) B.push(b); }).on('end', () => { const w = Buffer.concat(B); if (n >= 12e6 || w.toString('latin1', 0, 4) !== 'RIFF' || !(L > .2 && L < 60)) return end(400, 'Потрібен запис від 0,2 до 60 секунд'); const tmp = join(tmpdir(), `golos-${k}.wav`);
    try { writeFileSync(tmp, w); try { execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '80000', tmp, D + k + '.m4a']); } catch { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-b:a', '80k', D + k + '.m4a']); } save(l => { l[k] = own ? [L, own] : L; }); end(200, 'ok'); } catch (e) { end(500, 'Не вдалося стиснути запис: ' + e); } finally { rmSync(tmp, { force: true }); } });
};
/** онлайн під час розробки: разом із грою стартує server/server.mjs, а /api іде до нього тим самим портом. Свій сервер: VITE_API_URL=https://…, без онлайну: ONLINE=0, інший порт: API_PORT */
const PORT = +(process.env.API_PORT || 8787), online = process.env.ONLINE !== '0' && !process.env.VITE_API_URL;
const together = (s: ViteDevServer) => {
  const c = spawn(process.execPath, ['--no-warnings', 'server/server.mjs'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' }, stdio: ['ignore', 'ignore', 'pipe'] }), kill = () => { c.kill(); };
  let err = ''; c.stderr.on('data', b => { err = (err + b).slice(-4000); }); c.on('exit', n => { process.off('exit', kill); if (n) s.config.logger.warn(/EADDRINUSE/.test(err) ? `онлайн: порт ${PORT} уже зайнятий, беремо сервер, що там працює` : 'онлайн: сервер не стартував (потрібен Node 22.5+)\n' + err.slice(0, 600)); }); process.once('exit', kill); s.httpServer?.once('close', kill);
};
export default defineConfig({ base: './', define: online ? { __DEV_API__: 'import.meta.env.DEV' } : { __DEV_API__: 'false' }, /* ключі сервісів лишаються на диску */ server: { proxy: online ? { '/api': { target: 'http://127.0.0.1:' + PORT, ws: true } } : undefined, watch: { ignored: ['**/server/data.db*'] }, fs: { deny: ['**/server/data.db*', '.env', '.env.*', '*.{crt,pem}', '**/.git/**', '.*_key'] } }, worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 1500 }, plugins: [{ name: 'online', apply: 'serve', configureServer: s => { if (online && !s.config.server.middlewareMode) together(s); } }, { name: 'golos', apply: 'serve', configureServer: s => { s.middlewares.use('/__golos', golos); } }, { name: 'site-url', transformIndexHtml: h => h.replaceAll('%SITE%', site) }, { name: 'offline', apply: 'build', configResolved: c => { out = c.build.outDir; }, /* вихідні моделі лишаються в проєкті, гравцям іде лише полегшені m3.glb (tools/glb-webp.mjs) і cars/*.bin (tools/cars.mjs) */ closeBundle: () => { for (const f of ['2015_bmw_m3_f80.glb', '2016_bmw_m3_f80.glb', 'vaz_2109.glb', 'vaz-2101_1970-1980.glb']) rmSync(out + '/' + f, { force: true }); /* гравцям ідуть лише треки зі списку: оригінали поруч лишаються вдома */ try { const m = out + '/sound/music/', ok = new Set(JSON.parse(readFileSync(m + 'list.json', 'utf8')).map((t: { f: string }) => t.f)); for (const f of readdirSync(m)) if (f !== 'list.json' && !ok.has(f)) rmSync(m + f); } catch { } offline(out); } }] });
