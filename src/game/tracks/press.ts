/* Track press: the machine under a still finger sinks (CSS, [data-pressed]). */
import { Track } from './track.ts';

export class PressTrack extends Track {
  static override readonly key = 'press';

  /** the machine pressed */
  pressed: string | null = null;

  override step(): void {
    const gs = this.state.input, id = gs && (gs.phase === 'press' || gs.phase === 'hold') ? gs.id : null;
    const el = id && this.map.nodeEl(id);
    if (id === this.pressed && (!el || el.hasAttribute('data-pressed'))) return;
    for (const g of document.querySelectorAll('#graph [data-pressed]')) g.removeAttribute('data-pressed');
    this.pressed = id;
    if (el) el.setAttribute('data-pressed', '');
  }

  override mounted(): void { this.pressed = null; }
}
