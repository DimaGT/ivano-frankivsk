// Назва й логотип проєкту. Чотири варіанти: ember — помаранчевий знак і білий напис (темне тло), ember-dark — для світлого, white і ink — в один колір. Оригінали у високій якості: brand/.
export const NAME = 'Caliber Airlines';
export type Logo = 'ember' | 'ember-dark' | 'white' | 'ink';
const L: Partial<Record<string, HTMLImageElement>> = {}, wait: (() => void)[] = [];
/** картинка логотипа; доки не завантажилась — null, тоді малюємо напис шрифтом */
export function logo(k: Logo, mark = false): HTMLImageElement | null { const n = (mark ? 'mark-' : 'logo-') + (mark && k === 'ember-dark' ? 'ember' : k); let i = L[n]; if (!i) { i = L[n] = new Image(); i.onload = () => wait.splice(0).forEach(f => f()); i.src = `./brand/${n}.png`; } return i.complete && i.naturalWidth ? i : null; }
/** перемалювати, коли логотип довантажиться */
export const whenLogo = (f: () => void) => { wait.push(f); };
/** логотип висотою h; x — лівий край, середина чи правий край (align), y — верх. Повертає ширину */
export function drawLogo(g: CanvasRenderingContext2D, k: Logo, x: number, y: number, h: number, align: 'left' | 'center' | 'right' = 'left'): number {
  const i = logo(k), w = i ? h * i.naturalWidth / i.naturalHeight : h * 7.2, X = align === 'left' ? x : align === 'right' ? x - w : x - w / 2; if (i) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(i, X, y, w, h); return w; }
  g.save(); g.fillStyle = k === 'ink' || k === 'ember-dark' ? '#0d0e11' : '#fff'; g.font = `800 ${h * .8}px "Avenir Next","Segoe UI",Roboto,sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(NAME, x, y + h / 2, w); g.restore(); return w;
}
