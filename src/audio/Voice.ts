// Озвучені репліки: запис лежить у public/sound/voice/<ключ>.m4a, перелік із тривалостями — list.json. Ключ рахується з імені й тексту, тож код реплік нічого не знає про записи: є запис — звучить, нема — лишається текст. Васюта не озвучується ніколи. Репліки з адресою чи назвою всередині звучать без того речення: субтитр повний, запис коротший.
import type { GameAudio } from './Audio';
import { prefs } from '../game/Save';
import { YELL } from '../game/yells';

/** ключ репліки. Записи робить студія tools/golos.html */
export const voiceKey = (who: string, t: string) => { let h = 2166136261; for (const c of who + '|' + t) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
const MUTE = /Васют|Василь/, AIR = /Гнатюк|Рація|Диспетчер/, PHONE = /Зеник|Дизель/;
export class Voice {
  /** репліки, які пролунали в цій сесії */ heard = new Map<string, [string, string]>(); private list: Record<string, number | [number, string]> | null = null; private cur: AudioBufferSourceNode | null = null; private buf = new Map<string, Promise<AudioBuffer | null>>(); private n = 0;
  constructor(private audio: GameAudio) { void fetch('./sound/voice/list.json').then(r => r.ok ? r.json() : {}).then(l => { this.list = l; if (this.any) this.onReady(); }).catch(() => { this.list = {}; }); }
  onReady: () => void = () => { };
  get any() { return !!this.list && Object.keys(this.list).length > 0; }
  /** ключ запису: точний текст, а як його нема — той самий без одного речення (там, де гра підставляє вулицю чи трек) */
  private find(who: string, t: string) { const L = this.list; if (!L) return ''; const k = voiceKey(who, t); if (L[k]) return k; const s = t.match(/[^.!?…]+[.!?…]+[»"]?\s*/g); if (s && s.length > 1) for (let n = 1; n < s.length; n++) for (let i = 0; i + n <= s.length; i++) { const q = voiceKey(who, s.filter((_, j) => j < i || j >= i + n).join('').trim()); if (L[q]) return q; } return ''; }
  /** текст запису, якщо його сказали своїми словами */ own(who: string, t: string) { const e = this.list?.[voiceKey(who, t)]; return Array.isArray(e) && e[1] ? e[1] : t; }
  private load(k: string, c: AudioContext) { let p = this.buf.get(k); if (!p) { if (this.buf.size > 36) this.buf.delete(this.buf.keys().next().value!); this.buf.set(k, p = fetch(`./sound/voice/${k}.m4a`).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).catch(() => null)); } return p; }
  private lastY = '';
  /** глядач гукнув словами: здалеку глухо й з луною, на розмову не впливає */
  yell(kind: keyof typeof YELL, v: number, D: number, pan: number): boolean {
    const a = this.audio, c = a.ctx; if (!c || !a.echo || a.muted || !prefs.vVo || this.cur || !this.list) return false; const l = YELL[kind].filter(([w, t]) => t !== this.lastY && this.list![voiceKey(w, t)]); if (!l.length) return false; const [w, t] = l[Math.random() * l.length | 0]; this.lastY = t;
    void this.load(voiceKey(w, t), c).then(b => { if (!b || this.cur) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), e = c.createGain(); s.buffer = b; s.playbackRate.value = .95 + Math.random() * .1; f.type = 'lowpass'; f.frequency.value = 1500 + 7000 / (1 + D / 14); g.gain.value = 1.9 * v * prefs.vVo / (1 + D / 16); e.gain.value = .35 + Math.min(.5, D / 60); s.connect(f).connect(g); if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(a.game); } else g.connect(a.game); g.connect(e).connect(a.echo!.input); s.start(); }); return true;
  }
  /** сказати; повертає тривалість запису або 0. call — слухавка: вужча смуга */
  say(who: string, t: string, call = false): number {
    if (!MUTE.test(who)) this.heard.set(voiceKey(who, t), [who, t]); const k = this.find(who, t), e = this.list?.[k], L = Array.isArray(e) ? e[0] : e, a = this.audio, c = a.ctx; if (!L || !c || a.muted || !prefs.vVo || MUTE.test(who)) return 0; const id = ++this.n;
    void this.load(k, c).then(b => { if (!b || id !== this.n) return; this.stop(); const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = 1.15 * prefs.vVo; let o: AudioNode = s; if (AIR.test(who) || call || PHONE.test(who)) { const h = c.createBiquadFilter(), l = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = AIR.test(who) ? 480 : 260; l.type = 'lowpass'; l.frequency.value = AIR.test(who) ? 2700 : 3900; s.connect(h).connect(l); o = l; } o.connect(g).connect(a.speech); a.duck('talk', true); s.onended = () => { if (this.cur === s) { this.cur = null; a.duck('talk', false); } }; this.cur = s; s.start(); });
    return L;
  }
  stop() { const s = this.cur; this.cur = null; if (s) { try { s.stop(); } catch { /* уже скінчилось */ } this.audio.duck('talk', false); } }
}
