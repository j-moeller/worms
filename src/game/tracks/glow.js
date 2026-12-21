/* Track glow: the gesture's glow. A halo on the copy (brighter as a hold charges), an orb under the finger (it
 * beats, kit.pulse) or snapped onto its target (it holds still), a tether back to the copy, lines to the copies
 * picked. It fades out after the gesture; a copy the map zooms into (the zoom mode) keeps its glow. */
import { $, setA, pulse } from '../../kit.js';
import { Track } from './track.js';

export class GlowTrack extends Track {
  static key = 'glow';

  /** @param {import('./track.js').TrackContext} ctx */
  constructor(ctx) {
    super(ctx);
    /** the copy that glows */
    this.id = null;
    this.glow = 0; // the halo's strength
    this.orb = 0; // the orb's strength
    /** where the orb is (null: on the copy) */
    this.ox = null;
    this.oy = 0;
    this.or = 20; // its radius
    /** the machine the orb snapped onto */
    this.snap = null;
    /** @type {string[]} the copies picked (a link swipe) */
    this.group = [];
    this.groupKey = '';
    this.pt = 0; // the beat's time
    this.pa = 0; // the beat's strength
    this.swiping = false;
  }

  /** @param {number} dt */
  step(dt) {
    const { state, map } = this;
    const layer = $('#gest');
    if (!layer) return;
    const gs = state.input, live = !!gs && (gs.phase === 'hold' || gs.phase === 'held' || gs.phase === 'swipe');
    const z = state.findMode('zoom');
    const id = live ? gs.id : z ? z.id : null;
    const level = live && gs.phase === 'hold' ? 0.3 + 0.7 * gs.p : 1;
    if (id) {
      if (this.id !== id) Object.assign(this, { id, glow: 0, orb: 0, ox: null, or: 20, pa: 0 });
      const it = live && gs.phase === 'swipe' && gs.intent;
      this.snap = it && it.kind === 'attack' ? it.target : null;
      this.group = it && it.kind === 'link' ? it.picked.slice() : [];
    }
    if (!this.id) return;
    const a = map.graph.byId[this.id];
    const k = (/** @type {number} */ tau) => 1 - Math.exp(-dt / tau);
    const on = id === this.id, swiping = on && live && gs.phase === 'swipe';
    this.glow += ((on ? level : 0) - this.glow) * k(on ? 70 : 90);
    this.orb += ((swiping ? 1 : 0) - this.orb) * k(swiping ? 50 : 90);
    if (swiping && !this.swiping) this.pt = 0; // a new swipe: the beat starts from rest
    this.swiping = swiping;
    this.pt += dt;
    if (!a || (!on && this.glow < 0.02)) { layer.innerHTML = ''; this.id = null; this.groupKey = ''; return; }
    if (!layer.firstChild) layer.innerHTML = '<g class="glinks"></g><line class="tether"/><circle class="halo src"/><circle class="orb"/><circle class="orb-core"/>';
    const [links, tether, halo, orb, core] = layer.children;
    setA(halo, { cx: a.x, cy: a.y, r: map.ringR(a) + 18, opacity: this.glow });
    const t = this.snap && map.graph.byId[this.snap];
    if (swiping) { // on the finger, or springing onto the target
      const p = map.mapPt(gs.x, gs.y), to = t || p, f = k(t ? 45 : 12);
      if (this.ox == null) { this.ox = a.x; this.oy = a.y; }
      this.ox += (to.x - this.ox) * f;
      this.oy += (to.y - this.oy) * f;
      this.or += ((t ? map.ringR(t) + 16 : 20) - this.or) * k(60);
    }
    const ox = this.ox == null ? a.x : this.ox, oy = this.ox == null ? a.y : this.oy;
    this.pa += ((swiping && !t ? 1 : 0) - this.pa) * k(120); // on the finger it beats; on a target it holds still
    const b = pulse(this.pt, this.pa);
    setA(orb, { cx: ox, cy: oy, r: this.or * b.orb, opacity: this.orb * b.a });
    setA(core, { cx: ox, cy: oy, r: 3.5 * b.core, opacity: t ? 0 : this.orb });
    setA(tether, { x1: a.x, y1: a.y, x2: ox, y2: oy, opacity: this.orb });
    const gk = this.group.join();
    if (this.groupKey !== gk) {
      this.groupKey = gk;
      links.innerHTML = this.group.map((gid) => {
        const b = map.graph.byId[gid];
        return b ? `<line class="glink" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/><circle class="halo" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${(map.ringR(b) + 14).toFixed(1)}"/>` : '';
      }).join('');
    }
    setA(links, { opacity: this.glow });
  }

  mounted() { this.id = null; this.groupKey = ''; }
}
