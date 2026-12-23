// Граф вулиць для трафіку: вузли (перехрестя) та ребра з напрямком, шириною й світлофорами. Глухі кути відрізано.
export function trafficGraph(roads, signals, MIN, MAX) {
  const key = p => Math.round(p[0] * 20) + '_' + Math.round(p[1] * 20), use = new Map(), R = roads.filter(r => r.c <= 3 && r.p.length > 1), ins = p => p[0] > MIN[0] + 25 && p[0] < MAX[0] - 25 && p[1] > MIN[1] + 25 && p[1] < MAX[1] - 25;
  for (const r of R) r.p.forEach((p, i) => { const k = key(p); use.set(k, (use.get(k) || 0) + (i === 0 || i === r.p.length - 1 ? 1 : 2)); });
  const sg = new Map(signals.map(s => [key(s), 1])), nodes = new Map(), node = (p, w, c, sink) => { const k = key(p); let n = nodes.get(k); if (!n) nodes.set(k, n = { p, w: 0, c: 9, sink: 0, o: 0 }); n.w = Math.max(n.w, w); n.c = Math.min(n.c, c); n.sink ||= sink ? 1 : 0; return n; }; let E = [];
  for (const r of R) { let cur = [], from = false; const flush = (sink1) => { if (cur.length > 1) { const L = cur.reduce((s, q, i) => i ? s + Math.hypot(q[0] - cur[i - 1][0], q[1] - cur[i - 1][1]) : 0, 0); if (L > .5) E.push({ a: node(cur[0], r.w, r.c, from), b: node(cur.at(-1), r.w, r.c, sink1), p: cur, r, L }); } };
    r.p.forEach((p, i) => { if (!ins(p)) { flush(true); cur = []; from = true; return; } cur.push(p); if (i && i < r.p.length - 1 && use.get(key(p)) > 2) { flush(false); cur = [p]; from = false; } else if (i === r.p.length - 1) flush(false); }); }
  for (;;) { for (const n of nodes.values()) n.i = n.o = n.d = 0; for (const e of E) { e.a.o++; e.b.i++; e.a.d++; e.b.d++; if (!e.r.one) { e.a.i++; e.b.o++; } } const bad = n => !n.sink && (!n.o || !n.i || n.d < 2), m = E.length; E = E.filter(e => !bad(e.a) && !bad(e.b)); if (E.length === m) break; }
  const N = [...new Set(E.flatMap(e => [e.a, e.b]))]; N.forEach((n, i) => { n.id = i; });
  const e = E.map(e => { const s = []; let L = 0; e.p.forEach((p, i) => { if (i) L += Math.hypot(p[0] - e.p[i - 1][0], p[1] - e.p[i - 1][1]); if (sg.has(key(p))) s.push(Math.round(L * 10)); }); return [e.a.id, e.b.id, Math.round(e.r.w * 10), e.r.one, e.r.c, e.r.br >= 0 ? 1 : 0, s, e.p.flatMap(p => [Math.round(p[0] * 10), Math.round(p[1] * 10)])]; });
  console.log('трафік', { nodes: N.length, edges: E.length, km: Math.round(E.reduce((s, q) => s + q.L, 0) / 1000), signals: e.reduce((s, q) => s + q[6].length, 0) });
  return { n: N.map(n => [Math.round(n.w * 10), n.c, n.sink]), e };
}
