// Плакат із QR-кодом: для кав'ярні, афіші чи дверей під'їзду. Наводиш камеру телефона — гра відкривається саме на цьому місці.
import { drawLogo, logo } from '../ui/brand';
import { qr } from '../ui/qr';
import { give, stamp } from './frame';
logo('ember-dark');
const F = '"Avenir Next","Segoe UI",Roboto,sans-serif';
export function poster(name: string, url: string) {
  const W = 1240, H = 1754, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W; c.height = H; g.fillStyle = '#f6f2e9'; g.fillRect(0, 0, W, H); drawLogo(g, 'ember-dark', W / 2 - 420, 110, 840 * 167 / 1200); g.textAlign = 'center';
  const M = qr(url), n = M.length, q = 4, S = Math.floor(900 / (n + q * 2)), side = S * (n + q * 2), x = (W - side) / 2, y = 350; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, y, side, side, 28); g.fill(); g.fillStyle = '#14171d'; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (M[j][i]) g.fillRect(x + (i + q) * S, y + (j + q) * S, S, S);
  let f = 84; g.fillStyle = '#14171d'; g.font = `700 ${f}px ${F}`; const w = g.measureText(name).width; if (w > W - 160) g.font = `700 ${f *= (W - 160) / w}px ${F}`; g.fillText(name, W / 2, y + side + 140); g.fillStyle = '#5b5a55'; g.font = `500 42px ${F}`; g.fillText('Наведи камеру й проїдься тут боком', W / 2, y + side + 215); g.font = `500 28px ${F}`; g.fillText('Гра у браузері, без встановлення й реєстрації', W / 2, H - 80); return c;
}
export async function sendPoster(name: string, url: string) { const c = poster(name, url), b = await new Promise<Blob | null>(f => c.toBlob(f, 'image/png')); return b ? give(b, `caliber-airlines-qr-${stamp()}.png`, name) : 'cancel'; }
