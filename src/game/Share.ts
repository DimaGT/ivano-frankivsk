// Посилання: місце, заїзд, виклик із машиною-привидом. Усе вміщається в саму адресу, сервер не потрібен.
import { b64, unb64 } from './Save';

const base = () => location.origin + location.pathname;
export const placeLink = (n: string, x: number, z: number, h = 0) => `${base()}?at=${Math.round(x)},${Math.round(z)},${Math.round(h * 100)}&n=${encodeURIComponent(n)}`;
export interface Challenge { id: string; v: number; a: number; by: string; car: number; g: number[] | null }

/** шлях привида: 4 точки за секунду, різниці в півметра й двох градусах, стиснуто */
export async function pack(g: number[]): Promise<string> {
  const step = 10 / 4, n = Math.floor(g.length / 3 / step), out: number[] = []; if (n < 4) return ''; let px = 0, pz = 0, ph = 0; const put = (v: number) => { const z = v < 0 ? -v * 2 - 1 : v * 2; for (let q = z; ;) { if (q < 128) { out.push(q); break; } out.push(q & 127 | 128); q >>>= 7; } };
  for (let i = 0; i < n; i++) { const s = i * step, k = Math.floor(s), t = s - k, a = k * 3, b = Math.min(g.length / 3 - 1, k + 1) * 3, x = Math.round((g[a] + (g[b] - g[a]) * t) * 4), z = Math.round((g[a + 1] + (g[b + 1] - g[a + 1]) * t) * 4), h = Math.round((g[a + 2] + Math.atan2(Math.sin(g[b + 2] - g[a + 2]), Math.cos(g[b + 2] - g[a + 2])) * t) * 40); put(x - px); put(z - pz); put(h - ph); px = x; pz = z; ph = h; }
  const raw = new Uint8Array(out); if (!('CompressionStream' in window)) return '0' + b64(raw); const c = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); return c.length < raw.length ? '1' + b64(c) : '0' + b64(raw);
}
/** назад: [x, z, напрямок]… кожні чверть секунди */
export async function unpack(s: string): Promise<number[] | null> {
  try {
    if (s.length > 24000) return null; let b = unb64(s.slice(1)); if (s[0] === '1') b = new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    const v: number[] = []; let q = 0, sh = 0; for (const x of b) { q += (x & 127) * 2 ** sh; if (x & 128) sh += 7; else { v.push(q % 2 ? -(q + 1) / 2 : q / 2); q = sh = 0; } } const o: number[] = []; let x = 0, z = 0, h = 0; for (let i = 0; i + 2 < v.length; i += 3) { x += v[i]; z += v[i + 1]; h += v[i + 2]; if (Math.abs(x) > 4e4 || Math.abs(z) > 4e4) return null; o.push(x / 4, z / 4, h / 40); } return o.length > 11 ? o : null;
  } catch { return null; }
}
export async function challengeLink(id: string, v: number, a: number, by: string, car: number, g: number[]) { return `${base()}?race=${encodeURIComponent(id)}&s=${Math.round(v)}&a=${a}&c=${car}${by ? '&by=' + encodeURIComponent(by.slice(0, 20)) : ''}#g=${await pack(g)}`; }
export interface Opened { at?: [number, number, number, string]; ch?: Challenge; /** траса з майданчика */ lot?: string }
/** що просить адреса сторінки */
export async function opened(): Promise<Opened> {
  const P = new URLSearchParams(location.search), o: Opened = {}, at = (P.get('at') || '').split(',').map(Number); if (at.length >= 2 && at.every(Number.isFinite)) o.at = [at[0], at[1], (at[2] || 0) / 100, (P.get('n') || 'Місце').slice(0, 60)];
  const lot = P.get('lot'); if (lot && lot.length < 6000 && /^[\w-]+$/.test(lot)) o.lot = lot; const id = P.get('race'); if (id) { const g = /[#&]g=([\w-]+)/.exec(location.hash); o.ch = { id: id.slice(0, 40), v: Math.max(0, +(P.get('s') || 0) || 0), a: Math.max(0, Math.min(3, +(P.get('a') || 0) | 0)), by: (P.get('by') || '').replace(/[<>]/g, '').slice(0, 20), car: +(P.get('c') || 0) | 0, g: g ? await unpack(g[1]) : null }; } return o;
}
/** телефонне меню «Поділитися» або копія в буфер; повертає, що саме сталося */
export async function share(title: string, text: string, url: string, file?: File): Promise<'shared' | 'copied' | 'cancel' | 'fail'> {
  const d: ShareData = { title, text, url, ...(file ? { files: [file] } : {}) }; if (navigator.share && matchMedia('(pointer:coarse)').matches && (!file || navigator.canShare?.(d))) try { await navigator.share(d); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancel'; }
  try { await navigator.clipboard.writeText(text ? `${text}\n${url}` : url); return 'copied'; } catch { const t = document.createElement('textarea'); t.value = `${text}\n${url}`; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok ? 'copied' : 'fail'; }
}
