// Шпильки: нагороди з магнітів районів. Приколоті до сонцезахисного козирка в салоні, список — у вкладці «Місто».
import type { Game } from './Game';
export const PINS: [string, string, string][] = [['ice', 'Лід', 'малюнок слідами на Міському озері'], ['oil', 'Нафта', 'довгий занос біля верстата-качалки'], ['fly', 'Політ', 'стрибок на трампліні'], ['egg', 'Яйце', 'три чисті кола довкола Ратуші'], ['rail', 'Потяг', 'бути на переїзді раніше за потяг'], ['kids', 'Паровозик', 'прокатати дітей у парку']];
export class Pins {
  constructor(private game: Game) { this.show(); }
  has(id: string) { return !!this.game.save.flag('pin_' + id); }
  get all() { return PINS.filter(p => this.has(p[0])).length; }
  give(id: string) { if (this.has(id)) return false; const g = this.game, p = PINS.find(q => q[0] === id)!; g.save.flag('pin_' + id, 1); g.d.hud.toast(`Шпилька «${p[1]}» на козирку`, 'big'); g.d.audio.chime(8); this.show(); return true; }
  show() { this.game.d.car.model.interior.cabin.badges(PINS.map(p => this.has(p[0]))); }
}
