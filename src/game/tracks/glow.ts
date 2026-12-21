/* The gesture's glow. GlowView draws it and eases it frame by frame: a halo on the copy (brighter as a hold
 * charges), an orb under the finger (it beats, kit.pulse) or snapped onto its target (it holds still), a tether back
 * to the copy, lines to the copies picked. The game's GlowTrack drives it from the gesture in progress; it fades out
 * after the gesture, and a copy the map zooms into (the zoom mode) keeps its glow. The tutorial's swipe drives its
 * own GlowView. */
import { setA, pulse } from '../../kit.ts';
import { svgEl } from '../../dom.ts';
import { Track } from './track.ts';

interface Pt { x: number; y: number }
/** what the glow should show this frame */
export interface GlowFrame {
  /** the copy that glows, and its halo's radius */
  a: Pt;
  ra: number;
  /** whether the copy glows: its halo eases to level (0 … 1); otherwise the halo fades */
  on: boolean;
  level: number;
  /** whether the orb is out (a swipe); otherwise it fades where it is */
  out: boolean;
  /** where the orb goes while out: under the finger, or onto a machine it snapped to */
  to: Pt | null;
  /** the orb's radius on the machine it snapped to (null: it is on the finger, and beats) */
  snapR: number | null;
  /** the copies picked (a link swipe): where they are, and their halos' radius */
  group?: ReadonlyArray<Pt & { id: string; r: number }>;
}

export class GlowView {
  glow = 0; // the halo's strength
  orb = 0; // the orb's strength
  /** where the orb is (null: on the copy) */
  ox: number | null = null;
  oy = 0;
  or = 20; // its radius
  pt = 0; // the beat's time
  pa = 0; // the beat's strength
  out = false;
  /** its drawing (null: none) */
  g: SVGGElement | null = null;
  groupKey = '';

  /** a new copy glows: from nothing */
  reset(): void { Object.assign(this, { glow: 0, orb: 0, ox: null, or: 20, pa: 0 }); }

  /**
   * one frame of dt ms, drawn in layer (the map's gesture layer)
   * @returns false once it has faded out (its drawing is gone)
   */
  step(layer: Element, dt: number, f: GlowFrame): boolean {
    const k = (tau: number) => 1 - Math.exp(-dt / tau);
    const { a, on, out } = f;
    this.glow += ((on ? f.level : 0) - this.glow) * k(on ? 70 : 90);
    this.orb += ((out ? 1 : 0) - this.orb) * k(out ? 50 : 90);
    if (out && !this.out) this.pt = 0; // a new swipe: the beat starts from rest
    this.out = out;
    this.pt += dt;
    if (!on && this.glow < 0.02 && this.orb < 0.02) { this.clear(); return false; }
    if (!this.g || this.g.parentNode !== layer) {
      this.clear();
      this.g = svgEl('g', {});
      this.g.append(svgEl('g', { class: 'glinks' }), svgEl('line', { class: 'tether' }), svgEl('circle', { class: 'halo src' }), svgEl('circle', { class: 'orb' }), svgEl('circle', { class: 'orb-core' }));
      layer.appendChild(this.g);
    }
    const [links, tether, halo, orb, core] = this.g.children;
    setA(halo, { cx: a.x, cy: a.y, r: f.ra, opacity: this.glow });
    if (out && f.to) { // on the finger, or springing onto the target
      const g = k(f.snapR !== null ? 45 : 12);
      if (this.ox == null) { this.ox = a.x; this.oy = a.y; }
      this.ox += (f.to.x - this.ox) * g;
      this.oy += (f.to.y - this.oy) * g;
      this.or += ((f.snapR ?? 20) - this.or) * k(60);
    }
    const ox = this.ox == null ? a.x : this.ox, oy = this.ox == null ? a.y : this.oy;
    this.pa += ((out && f.snapR === null ? 1 : 0) - this.pa) * k(120); // on the finger it beats; on a target it holds still
    const b = pulse(this.pt, this.pa);
    setA(orb, { cx: ox, cy: oy, r: this.or * b.orb, opacity: this.orb * b.a });
    setA(core, { cx: ox, cy: oy, r: 3.5 * b.core, opacity: f.snapR !== null ? 0 : this.orb });
    setA(tether, { x1: a.x, y1: a.y, x2: ox, y2: oy, opacity: this.orb });
    const group = f.group || [], gk = group.map((p) => p.id).join();
    if (this.groupKey !== gk) {
      this.groupKey = gk;
      links.replaceChildren(...group.flatMap((p) => [
        svgEl('line', { class: 'glink', x1: a.x.toFixed(1), y1: a.y.toFixed(1), x2: p.x.toFixed(1), y2: p.y.toFixed(1) }),
        svgEl('circle', { class: 'halo', cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: p.r.toFixed(1) }),
      ]));
    }
    setA(links, { opacity: this.glow });
    return true;
  }

  /** its drawing goes */
  clear(): void { if (this.g) this.g.remove(); this.g = null; this.groupKey = ''; }
}

export class GlowTrack extends Track {
  static override readonly key = 'glow';

  readonly view = new GlowView();
  /** the copy that glows */
  id: string | null = null;
  /** the machine the orb snapped onto */
  snap: string | null = null;
  /** the copies picked (a link swipe) */
  group: string[] = [];

  override step(dt: number): void {
    const { state, map } = this;
    const layer = map.layer('gest');
    if (!layer) return;
    const gs = state.input, live = !!gs && (gs.phase === 'hold' || gs.phase === 'held' || gs.phase === 'swipe');
    const z = state.findMode('zoom');
    const id = live ? gs.id : z ? z.id : null;
    const level = live && gs.phase === 'hold' ? 0.3 + 0.7 * gs.p : 1;
    if (id) {
      if (this.id !== id) { this.id = id; this.view.reset(); }
      const it = live && gs.phase === 'swipe' && gs.intent;
      this.snap = it && it.kind === 'attack' ? it.target : null;
      this.group = it && it.kind === 'link' ? it.picked.slice() : [];
    }
    if (!this.id) return;
    const a = map.graph!.byId[this.id];
    const on = id === this.id, swiping = on && live && gs.phase === 'swipe';
    const t = this.snap ? map.graph!.byId[this.snap] : null;
    const shown = !!a && this.view.step(layer, dt, {
      a, ra: a ? map.ringR(a) + 18 : 0, on, level, out: swiping,
      to: swiping ? t || map.mapPt(gs.x, gs.y) : null,
      snapR: t ? map.ringR(t) + 16 : null,
      group: this.group.flatMap((gid) => { const b = map.graph!.byId[gid]; return b ? [{ id: gid, x: b.x, y: b.y, r: map.ringR(b) + 14 }] : []; }),
    });
    if (!shown) { this.view.clear(); this.id = null; }
  }

  override mounted(): void { this.id = null; this.view.clear(); }
}
