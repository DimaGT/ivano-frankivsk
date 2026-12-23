// Світлофори: вузол OSM лежить на осі дороги, а стовп має стояти на тротуарі праворуч від водія, що під'їжджає.
// Для кожного напрямку, яким до світлофора справді можна під'їхати, шукаємо вільне місце перед стоп-лінією.
const key = p => Math.round(p[0] * 20) + '_' + Math.round(p[1] * 20);
/** ctx: roads, inBounds, onDeck, free(x, z, r): чи вільна точка від доріг, будинків і предметів. Повертає [x, z, напрямок] */
export function placeSignals(signals, { roads, inBounds, onDeck, free }) {
  const nd = new Map(), R = roads.filter(r => r.c < 4 && r.p.length > 1); for (const r of R) r.p.forEach((p, i) => { const k = key(p); let a = nd.get(k); if (!a) nd.set(k, a = []); if (i) a.push([r, i, -1]); if (i < r.p.length - 1) a.push([r, i, 1]); });
  const arms = p => nd.get(key(p)) || [], out = [], sigAt = new Set(signals.map(key)), st = { вузлів: 0, стовпів: 0, 'без місця': 0 };
  /** точки вздовж дороги від вузла; зупиняється на наступному перехресті */
  const walk = ([r, i, d], max) => {
    const q = [{ p: r.p[i], r }]; let L = 0, end = null; while (L < max) { const a = r.p[i], b = r.p[i + d]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); i += d; q.push({ p: b, r }); const n = arms(b); if (n.length !== 2) { end = n.length > 2 ? b : null; break; } const nx = n.find(([s, j, e]) => !(s === r && j === i && e === -d)); if (!nx) break; [r, i, d] = nx; }
    return { q, L, end };
  };
  for (const S of signals) {
    if (!inBounds(S[0], S[1])) continue; const A = arms(S); if (!A.length) continue; st.вузлів++; const junction = A.length > 2, t = S[2] || {}, cross = /traffic_signals/.test(t.crossing || '') || t.crossing_ref, D = t['traffic_signals:direction'];
    let list = A.filter(([r, , d]) => !(r.one && d > 0)); // їхати до вузла проти одностороннього руху не можна
    if (!junction) { if (D === 'forward') list = list.filter(a => a[2] < 0); else if (D === 'backward') list = list.filter(a => a[2] > 0); else if (!cross && list.length > 1) { const w = list.map(a => { const b = A.find(q => q !== a), e = walk(b, 45); return e.end ? e.L : 1e9; }), m = Math.min(...w); if (m < 1e9) list = [list[w.indexOf(m)]]; } }
    for (const a of list) {
      const { q, L, end } = walk(a, 26), other = junction ? Math.max(0, ...A.filter(b => b[0] !== a[0]).map(b => b[0].w / 2)) : 0, s0 = junction ? Math.max(2, other + .8) : cross ? 2.8 : .5;
      if (junction && end && L < 16 && sigAt.has(key(end))) continue; // коротка перемичка всередині одного перехрестя
      let done = false, acc = 0; for (let i = 1; i < q.length && !done; i++) {
        const P = q[i - 1].p, Q = q[i].p, l = Math.hypot(Q[0] - P[0], Q[1] - P[1]); if (l < .05) continue; const ux = (P[0] - Q[0]) / l, uz = (P[1] - Q[1]) / l, w = q[i].r.w / 2; // u — напрямок руху до світлофора
        for (let s = Math.max(0, s0 - acc); s <= l && acc + s < 24 && !done; s += .8) for (let o = w + .65; o < w + 3.3; o += .35) {
          const x = P[0] - ux * s - uz * o, z = P[1] - uz * s + ux * o; if (!inBounds(x, z) || onDeck(x, z) || !free(x, z, .35)) continue; done = true;
          if (!out.some(v => Math.hypot(v[0] - x, v[1] - z) < 14 && Math.sin(v[2]) * ux + Math.cos(v[2]) * uz > .7)) { out.push([x, z, Math.atan2(ux, uz)]); st.стовпів++; } break; }
        acc += l;
      }
      if (!done) st['без місця']++;
    }
  }
  console.log('світлофори', JSON.stringify(st)); return out;
}
