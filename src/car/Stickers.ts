// Наліпки на передніх дверях: малюнок на полотні, у лак його кладе шейдер кузова, тож зайвих викликів малювання немає.
import * as THREE from 'three';

const W = 1024, H = 400, F = '"Avenir Next","Segoe UI",Roboto,sans-serif';
/** прямокутник на дверях: центр z, центр y, ширина, висота, м */
export const PLACE = [.16, .655, .98, .383] as const;
type G2 = CanvasRenderingContext2D;
const fit = (g: G2, t: string, max: number, size: number, style: string) => { g.font = `${style} ${size}px ${F}`; const w = g.measureText(t).width; if (w > max) { size *= max / w; g.font = `${style} ${size}px ${F}`; } return size; };
/** район: 1 — біла, 2 — з синьо-жовтою смугою, 3 — золота з рамкою */
function area(g: G2, name: string, k: number) {
  const gold = g.createLinearGradient(0, 90, 0, 310); gold.addColorStop(0, '#ffe9a8'); gold.addColorStop(.5, '#e2a92f'); gold.addColorStop(1, '#b57a16'); const col = k > 2 ? gold : '#f4f5f7', s = fit(g, name.toUpperCase(), W - 150, 190, 'italic 800'); g.textAlign = 'center'; g.fillStyle = col; g.fillText(name.toUpperCase(), W / 2, 205 + s * .34);
  g.fillRect(70, 306, W - 140, 10); if (k > 1) { g.fillStyle = '#1f62d0'; g.fillRect(70, 322, W - 140, 16); g.fillStyle = '#ffcf1f'; g.fillRect(70, 338, W - 140, 16); } g.fillStyle = col; g.font = `700 42px ${F}`; g.fillText(k > 2 ? 'ПРОЇХАНО ВСЕ' : 'ІВАНО-ФРАНКІВСЬК', W / 2, 92); if (k > 2) { g.strokeStyle = gold; g.lineWidth = 9; g.beginPath(); g.roundRect(18, 26, W - 36, H - 52, 44); g.stroke(); }
}
/** смуга хрестиком: ромби й гілочки, чотири кольори */
function embroidery(g: G2) {
  const S = 13, N = Math.floor(W / S), put = (x: number, y: number, c: string) => { g.fillStyle = c; g.fillRect(x * S + 1, 60 + y * S + 1, S - 2, S - 2); }, R = '#c4152a', B = '#141416', Y = '#f0b429', T = 26; g.fillStyle = '#f2ecdf'; g.fillRect(0, 48, W, 310); for (let x = 0; x < N; x++) { for (const y of [0, 21]) if (x % 2 === 0) put(x, y, B); for (const y of [1, 20]) put(x, y, R); const q = (x % T) - T / 2; for (let y = 0; y < 17; y++) { const d = Math.abs(q) + Math.abs(y - 8); if (d === 8 || d === 7) put(x, y + 2, R); else if (d === 5) put(x, y + 2, B); else if (d < 3) put(x, y + 2, d ? R : Y); else { const e = Math.abs(Math.abs(q) - T / 2) + Math.abs(y - 8); if (e < 4) put(x, y + 2, e === 2 ? Y : e < 2 ? B : R); else if (e === 5) put(x, y + 2, B); } } }
}
const WORD: Record<string, (g: G2) => void> = {
  vysh: embroidery,
  ifd: g => { g.fillStyle = '#f4f5f7'; g.textAlign = 'center'; fit(g, 'IF DRIFT', W - 80, 230, 'italic 800'); g.fillText('IF DRIFT', W / 2, 260); g.fillStyle = '#ff8a3c'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(90 + i * 40, 310); g.lineTo(112 + i * 40, 310); g.lineTo(96 + i * 40, 350); g.lineTo(74 + i * 40, 350); g.fill(); } g.fillRect(290, 322, W - 370, 12); },
  yoy: g => { g.fillStyle = '#ffcf1f'; g.beginPath(); g.ellipse(W / 2, 190, 400, 158, -.05, 0, 7); g.fill(); g.beginPath(); g.moveTo(250, 290); g.lineTo(190, 392); g.lineTo(360, 322); g.fill(); g.fillStyle = '#12141c'; g.textAlign = 'center'; g.font = `italic 800 210px ${F}`; g.fillText('Йой!', W / 2, 262); },
  flag: g => { for (const [c, y] of [['#1f62d0', 0], ['#ffcf1f', 1]] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(130 - y * 45, 120 + y * 80); g.lineTo(W - 10 - y * 45, 120 + y * 80); g.lineTo(W - 55 - y * 45, 200 + y * 80); g.lineTo(85 - y * 45, 200 + y * 80); g.fill(); } },
  bam: g => { g.lineWidth = 26; g.lineJoin = 'round'; g.strokeStyle = '#12141c'; g.fillStyle = '#e2342b'; g.textAlign = 'center'; g.save(); g.translate(W / 2, 285); g.rotate(-.06); g.font = `italic 800 330px ${F}`; g.strokeText('БАМ', 0, 0); g.fillText('БАМ', 0, 0); g.restore(); },
};
export class Stickers {
  u = { uStk: { value: null as THREE.Texture | null }, uStkK: { value: 0 } }; private c = document.createElement('canvas'); private cur = '';
  /** id: '' — нічого, a<район>:<рівень>, інакше назва малюнка; name — підпис району */
  set(id: string, name = '', k = 1) {
    const key = id + name + k; if (key === this.cur) return; this.cur = key; const f = WORD[id]; if (!id || !f && !name) { this.u.uStkK.value = 0; return; } const c = this.c; c.width = W; c.height = H; const g = c.getContext('2d')!; if (f) f(g); else area(g, name, k);
    this.u.uStk.value?.dispose(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; this.u.uStk.value = t; this.u.uStkK.value = 1;
  }
  constructor() { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; this.u.uStk.value = t; }
}
const [Z, Y, w, h] = PLACE;
/** у шейдер лаку: по обидва боки напис читається зліва направо */
export const STICK = `if(uStkK>.5&&abs(vL.x)>.62){ vec2 q=vec2((vL.z-${Z.toFixed(3)})*sign(vL.x)/${w.toFixed(3)}*-1.+.5,(vL.y-${Y.toFixed(3)})/${h.toFixed(3)}+.5); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec4 t=texture2D(uStk,q); diffuseColor.rgb=mix(diffuseColor.rgb,t.rgb*.82,t.a); } }`;
