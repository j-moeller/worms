/* Track press: the machine under a still finger sinks (CSS, [data-pressed]). */
import { Track } from './track.js';

export class PressTrack extends Track {
  static key = 'press';

  /** @param {import('./track.js').TrackContext} ctx */
  constructor(ctx) {
    super(ctx);
    /** @type {string | null} the machine pressed */
    this.pressed = null;
  }

  step() {
    const gs = this.state.input, id = gs && (gs.phase === 'press' || gs.phase === 'hold') ? gs.id : null;
    const el = id && this.map.nodeEl(id);
    if (id === this.pressed && (!el || el.hasAttribute('data-pressed'))) return;
    for (const g of document.querySelectorAll('#graph [data-pressed]')) g.removeAttribute('data-pressed');
    this.pressed = id;
    if (el) el.setAttribute('data-pressed', '');
  }

  mounted() { this.pressed = null; }
}
