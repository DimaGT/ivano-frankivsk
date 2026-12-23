// Встановлення на телефон і гра без інтернету. Працює лише в зібраній версії за https (або на localhost).
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
type Ask = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: string }> };
const alone = () => matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches || !!(navigator as any).standalone;
export class Offline {
  private ask: Ask | null = null; private btn = $<HTMLButtonElement>('#install'); private txt = $('#offline'); private reg: ServiceWorkerRegistration | null = null;
  constructor() {
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.ask = e as Ask; this.draw(); }); addEventListener('appinstalled', () => { this.ask = null; this.draw(); });
    this.btn.onclick = async () => { if (this.ask) { const a = this.ask; this.ask = null; await a.prompt(); await a.userChoice.catch(() => 0); this.draw(); } else this.txt.textContent = 'У Safari натисни «Поділитись», потім «На початковий екран».'; }; this.draw();
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return; navigator.serviceWorker.addEventListener('message', e => { const k = e.data?.off; if (typeof k !== 'number') return; this.txt.textContent = k >= 1 ? 'Місто збережено: гра працює й без інтернету.' : e.data.err !== undefined ? 'Для гри без інтернету збережено не все. Решта докачається згодом.' : `Зберігаємо місто для гри без інтернету: ${Math.round(k * 100)}%`; });
    navigator.serviceWorker.register('./sw.js').then(r => { this.reg = r; }).catch(e => console.warn('офлайн', e));
  }
  private get ios() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1; }
  private draw() { this.btn.hidden = alone() || !(this.ask || this.ios); }
  /** гра вже йде — можна тихо докачати решту міста; економія трафіку вимикає це */
  rest() { const c = (navigator as any).connection; if (!import.meta.env.PROD || !('serviceWorker' in navigator) || c?.saveData || /2g/.test(c?.effectiveType || '')) return; void navigator.serviceWorker.ready.then(r => (r.active || this.reg?.active)?.postMessage('all')); }
}
