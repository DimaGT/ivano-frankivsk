// Музика місця: здалеку крізь стіни чути глухий бас, поруч звук відкривається. Одночасно звучить лише одне місце.
import { SONGS, Sequencer, type buildBank } from './techno';
type Bank = Awaited<ReturnType<typeof buildBank>>;
export class Venue {
  private lp: BiquadFilterNode; private g: GainNode; private seq: Sequencer; private song = -1; private quiet = 0;
  constructor(private c: AudioContext, bank: Bank, out: AudioNode, echo: AudioNode) { this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 120; this.lp.Q.value = .6; this.g = c.createGain(); this.g.gain.value = 0; const s = c.createGain(); s.gain.value = .22; this.lp.connect(this.g).connect(out); this.g.connect(s).connect(echo); this.seq = new Sequencer(c, bank, this.lp); this.seq.onEnd = () => { this.song = -1; }; }
  get beat() { return this.seq.on ? this.seq.beat : 0; }
  /** vol 0–1; open 0 — крізь стіни, 1 — просто неба поруч */
  set(vol: number, open: number, song: number, dt: number) {
    const t = this.c.currentTime; this.g.gain.setTargetAtTime(vol, t, .18); this.lp.frequency.setTargetAtTime(110 * Math.pow(130, Math.max(0, Math.min(1, open))), t, .12); this.quiet = vol > .004 ? 0 : this.quiet + dt;
    if (this.quiet > 2) { if (this.seq.on) this.seq.stop(); this.song = -1; } else if (vol > .004 && (this.song !== song || !this.seq.on)) { this.song = song; this.seq.play(SONGS[song % SONGS.length], Math.floor(Math.random() * 3) * 8); }
  }
}
