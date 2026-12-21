/* Track shake: a copy being held trembles, more as the hold charges. */
import { reduceMotion } from '../../kit.js';
import { Track } from './track.js';

export class ShakeTrack extends Track {
  static key = 'shake';

  /** @param {import('./track.js').TrackContext} ctx */
  constructor(ctx) {
    super(ctx);
    /** @type {string | null} the copy that trembles */
    this.id = null;
    this.t = 0; // how long it has trembled (ms)
  }

  /** the part of the copy that trembles @param {string} id @returns {SVGElement | null} */
  land(id) { return this.map.nodeEl(id) && this.map.nodeEl(id).querySelector('.land'); }

  /** @param {string} id */
  still(id) {
    const el = this.land(id);
    if (el) { el.style.translate = ''; el.style.rotate = ''; }
  }

  /** @param {number} dt */
  step(dt) {
    const gs = this.state.input, id = gs && gs.phase === 'hold' && !reduceMotion ? gs.id : null;
    if (this.id && this.id !== id) { this.still(this.id); this.id = null; }
    if (!id) return;
    if (this.id !== id) { this.id = id; this.t = 0; }
    this.t += dt;
    const el = this.land(id);
    if (!el) return;
    const p = gs.p, a = 0.3 + 1.7 * p * p, r = 3 * p * p, t = this.t;
    el.style.translate = `${(a * Math.sin(t * 0.16)).toFixed(2)}px ${(0.7 * a * Math.sin(t * 0.21 + 1.3)).toFixed(2)}px`;
    el.style.rotate = `${(r * Math.sin(t * 0.13 + 0.7)).toFixed(2)}deg`;
  }

  mounted() { this.id = null; }

  dispose() { if (this.id) this.still(this.id); }
}
