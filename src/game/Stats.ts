// Анонімний лічильник: чи гра завантажилась, рушила, доїхала до фінішу, скільки к/с, чи була помилка. Без імен, адрес і постійних міток.
// Нічого не надсилає, поки при збірці не задано VITE_STATS_URL. Без нього останні помилки лишаються на пристрої, їх можна скопіювати з меню.
const URL_ = (import.meta.env.VITE_STATS_URL as string | undefined) || '', sent = new Set<string>(), t0 = performance.now(); export const errors: string[] = []; let q = '', n = 0;
export function track(e: string, v: string | number = '') {
  if (!URL_ || n++ > 40) return; const b = JSON.stringify({ e, v, q, s: Math.round((performance.now() - t0) / 1000), m: matchMedia('(pointer:coarse)').matches ? 1 : 0, w: innerWidth, h: innerHeight }); try { navigator.sendBeacon?.(URL_, b) || void fetch(URL_, { method: 'POST', body: b, keepalive: true, mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => { }); } catch { }
}
export const once = (e: string, v: string | number = '') => { if (sent.has(e)) return; sent.add(e); track(e, v); };
export const quality = (v: string) => { q = v; };
const clean = (s: string) => s.replace(/https?:\/\/[^\s)]+\/([\w.-]+)/g, '$1').slice(0, 400);
export function watch() {
  const add = (m: string, st = '') => { const s = clean(m + ' ' + st.split('\n').slice(1, 3).map(l => l.trim()).join(' ')); if (errors.includes(s)) return; errors.push(s); if (errors.length > 8) errors.shift(); track('error', s); };
  addEventListener('error', e => add(e.message || 'помилка', e.error?.stack)); addEventListener('unhandledrejection', e => add(String(e.reason?.message || e.reason), e.reason?.stack));
  document.querySelector('#view')?.addEventListener('webglcontextlost', e => { e.preventDefault(); add('webglcontextlost'); });
}
