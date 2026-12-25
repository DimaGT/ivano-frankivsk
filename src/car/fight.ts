// Бокс і боротьба для вінілів: намальовано кодом з нуля, без чужих емблем. Поле — висота 1000, ширина за співвідношенням.
type G2 = CanvasRenderingContext2D; type P = [number, number];
const INK = '#15121a', SKIN = '#e9b48c', SKIN2 = '#c98a62', TAU = Math.PI * 2;
/** кінцівка: два кола різного радіуса, з'єднані дотичними */
const limb = (g: G2, a: P, r: number, b: P, q: number) => { const h = Math.atan2(b[1] - a[1], b[0] - a[0]), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = Math.acos(Math.max(-1, Math.min(1, (r - q) / l))); g.beginPath(); g.arc(a[0], a[1], r, h + k, h - k + TAU); g.arc(b[0], b[1], q, h - k, h + k); g.closePath(); };
type Part = [P, number, P, number, string];
/** спершу спільний контур, потім кольори: фігура читається однією плямою навіть здалеку */
const body = (g: G2, L: Part[], w = 13) => { g.lineJoin = 'round'; for (const [a, r, b, q] of L) { limb(g, a, r + w, b, q + w); g.fillStyle = INK; g.fill(); } for (const [a, r, b, q, c] of L) { limb(g, a, r, b, q); g.fillStyle = c; g.fill(); g.save(); g.clip(); limb(g, [a[0] + r * .55, a[1] + r * .5], r, [b[0] + q * .55, b[1] + q * .5], q); g.globalAlpha = .16; g.fillStyle = '#3a1030'; g.fill(); g.restore(); } };
const line = (g: G2, w: number, c: string, ...p: P[]) => { g.beginPath(); p.forEach(q => g.lineTo(q[0], q[1])); g.lineWidth = w; g.strokeStyle = c; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
/** рукавиця: кулак дивиться вздовж a, r — розмір */
export const glove = (g: G2, x: number, y: number, r: number, a: number, c: string, cuff: string, flip = 1) => {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(r / 100, r / 100 * flip); g.lineJoin = 'round'; const shape = (d: string, f: string) => { const p = new Path2D(d); g.fillStyle = f; g.fill(p); g.lineWidth = 14; g.strokeStyle = INK; g.stroke(p); };
  shape('M-170-52 L-78-62 L-78 62 L-170 52 Z', cuff); shape('M-92-66 C-40-112 70-118 104-56 C124-14 118 40 84 66 C40 94-40 92-92 66 Z', c); shape('M-58 6 C-20-10 44-6 58 26 C64 58 22 74-14 66 C-44 60-66 50-74 34', c);
  g.globalAlpha = .55; line(g, 13, '#ffffff', [-34, -76], [22, -84], [62, -62]); g.globalAlpha = 1; line(g, 8, INK, [-150, -20], [-104, -24]); line(g, 8, INK, [-150, 12], [-104, 12]); g.restore();
};
/** пара рукавиць на шнурку */
export const gloves = (g: G2, c: string, cuff: string) => { line(g, 26, INK, [330, 330], [420, 60], [500, 20], [580, 60], [670, 330]); line(g, 12, '#f4f1ea', [330, 330], [420, 60], [500, 20], [580, 60], [670, 330]); glove(g, 285, 620, 205, Math.PI / 2 + .16, c, cuff, -1); glove(g, 715, 620, 205, Math.PI / 2 - .16, c, cuff); };
const head = (g: G2, x: number, y: number, r: number, f: number, gear: string, tilt = 0) => { g.save(); g.translate(x, y); g.rotate(tilt); g.scale(f * r / 100, r / 100); g.lineJoin = 'round'; const s = (d: string, c: string, w = 13) => { const p = new Path2D(d); g.fillStyle = c; g.fill(p); g.lineWidth = w; g.strokeStyle = INK; g.stroke(p); };
  s('M-84-20 C-84-96 70-118 88-34 L98 2 L112 26 L92 34 C92 62 88 84 66 92 L10 96 C-50 92-84 50-84-20Z', SKIN); s('M-90-14 C-98-104 60-134 92-46 C40-66 10-58-6-22 C-22-10-40 20-58 34 C-78 24-88 8-90-14Z', '#2a1d18'); if (gear) { s('M-52-20 a34 38 0 1 0 1 0Z', gear, 11); line(g, 16, gear, [-30, -30], [40, -88]); line(g, 14, gear, [-24, 46], [30, 92]); } else s('M-34-2 a18 24 0 1 0 1 0Z', SKIN2, 8); line(g, 13, INK, [40, -26], [84, -14]); g.fillStyle = INK; g.beginPath(); g.arc(68, 4, 8, 0, TAU); g.fill(); line(g, 9, INK, [58, 58], [90, 56]); g.restore(); };
/** боксер б'є передньою */
export const boxer = (g: G2, c: string, sh: string) => {
  body(g, [[[430, 620], 78, [300, 770], 52, SKIN2], [[300, 770], 50, [190, 930], 30, SKIN2], [[190, 930], 34, [240, 962], 30, '#f4f1ea']]);
  body(g, [[[500, 620], 80, [610, 760], 56, SKIN], [[610, 760], 52, [600, 930], 32, SKIN], [[600, 930], 36, [670, 962], 30, '#f4f1ea']]);
  body(g, [[[470, 350], 118, [455, 570], 86, SKIN]]); line(g, 7, SKIN2, [500, 420], [560, 410]); line(g, 7, SKIN2, [480, 470], [475, 560]);
  body(g, [[[455, 590], 92, [365, 700], 78, sh], [[475, 590], 92, [560, 700], 82, sh]]); line(g, 34, c, [366, 560], [550, 560]); line(g, 10, '#ffffff', [600, 640], [622, 720]);
  head(g, 540, 190, 98, 1, ''); body(g, [[[560, 330], 62, [730, 330], 46, SKIN], [[730, 330], 44, [880, 290], 36, SKIN]]); glove(g, 985, 268, 104, -.18, c, '#f4f1ea');
  body(g, [[[400, 350], 64, [450, 500], 46, SKIN], [[450, 500], 44, [590, 420], 34, SKIN]]); glove(g, 655, 372, 98, -.7, c, '#f4f1ea');
};
/** двоє в стійці: захват за шию й руку */
export const grip = (g: G2, a: string, b: string) => {
  const one = (f: number, c: string, gear: string, back: boolean) => { g.save(); g.translate(750, 0); g.scale(f, 1); g.translate(-750, 0); if (back) { body(g, [[[330, 610], 80, [330, 780], 52, SKIN2], [[330, 780], 48, [190, 930], 30, SKIN2], [[190, 930], 36, [250, 958], 30, INK]]); body(g, [[[580, 420], 52, [760, 520], 42, SKIN2], [[760, 520], 40, [850, 610], 34, SKIN2]]); }
    else { body(g, [[[360, 610], 84, [500, 750], 56, SKIN], [[500, 750], 50, [470, 930], 32, SKIN], [[470, 930], 36, [545, 958], 30, INK]]); body(g, [[[560, 400], 112, [360, 580], 96, c], [[360, 600], 92, [440, 690], 70, c]]); line(g, 12, '#ffffff', [470, 560], [505, 620]); head(g, 690, 300, 92, 1, gear, .34); body(g, [[[560, 390], 62, [720, 440], 46, SKIN], [[720, 440], 44, [850, 330], 36, SKIN]]); } g.restore(); };
  one(1, a, b, true); one(-1, b, a, true); one(-1, b, a, false); one(1, a, b, false);
};
/** кидок прогином */
export const toss = (g: G2, a: string, b: string) => {
  body(g, [[[770, 230], 80, [960, 150], 54, SKIN2], [[960, 150], 48, [1100, 250], 30, SKIN2], [[1100, 250], 36, [1140, 300], 30, INK]]); body(g, [[[770, 240], 84, [930, 300], 56, SKIN], [[930, 300], 50, [1070, 400], 30, SKIN], [[1070, 400], 36, [1090, 455], 30, INK]]);
  body(g, [[[760, 610], 78, [860, 760], 54, SKIN2], [[860, 760], 50, [820, 930], 32, SKIN2], [[820, 930], 36, [900, 958], 30, INK]]); body(g, [[[720, 620], 80, [740, 780], 56, SKIN], [[740, 780], 50, [650, 930], 32, SKIN], [[650, 930], 36, [725, 958], 30, INK]]);
  body(g, [[[740, 240], 98, [520, 300], 108, b], [[770, 236], 92, [830, 230], 78, b]]); head(g, 385, 380, 88, -1, a, -1.5); body(g, [[[500, 340], 56, [380, 520], 42, SKIN], [[380, 520], 40, [270, 640], 32, SKIN]]);
  body(g, [[[560, 440], 108, [720, 590], 90, a], [[730, 600], 90, [745, 680], 72, a]]); head(g, 455, 545, 86, -1, b, .7); body(g, [[[600, 420], 60, [760, 400], 44, SKIN], [[760, 400], 42, [660, 270], 38, SKIN]]);
};
/** чемпіонський пояс */
export const belt = (g: G2, c: string, gold: string) => {
  g.lineJoin = 'round'; const s = (d: string, f: string, w = 14) => { const p = new Path2D(d); g.fillStyle = f; g.fill(p); g.lineWidth = w; g.strokeStyle = INK; g.stroke(p); }; s('M30 330 C500 210 700 200 1100 200 C1500 200 1700 210 2170 330 L2170 700 C1700 820 1500 830 1100 830 C700 830 500 820 30 700Z', c);
  for (const x of [420, 1780]) { g.save(); g.translate(x, 505); s('M-150-150 L150-170 L190 0 L150 190 L-150 170 L-190 0Z', gold); g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = i % 2 ? 42 : 100; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.restore(); }
  g.save(); g.translate(1100, 515); g.beginPath(); for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, r = i % 2 ? 420 : 468; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = gold; g.fill(); g.lineWidth = 16; g.strokeStyle = INK; g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(0, 0, 345, 0, TAU); g.fill(); g.lineWidth = 12; g.stroke(); g.lineWidth = 14; g.strokeStyle = gold; g.beginPath(); g.arc(0, 0, 305, 0, TAU); g.stroke(); g.fillStyle = gold; g.textAlign = 'center'; g.font = '800 128px "Avenir Next","Segoe UI",Roboto,sans-serif'; g.fillText('ЧЕМПІОН', 0, 45, 560); g.font = '700 74px "Avenir Next","Segoe UI",Roboto,sans-serif'; g.fillText('ФРАНИК', 0, 150); g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = i % 2 ? 34 : 82; g.lineTo(Math.cos(a) * r, -170 + Math.sin(a) * r); } g.fill(); g.restore();
};
