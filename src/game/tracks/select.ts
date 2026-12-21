/* Track select: the selected copy's compute ring builds and the copy grows with it; when the ring closes the copy
 * takes the weight (select:landed). A copy let go unwinds: the ring runs back to the top, last segment first,
 * and the copy shrinks in step. A poked machine bounces: it grows as if selected, squashes at the top, and
 * settles back (bounce:landed). Hears selected (where the growth starts) and poked. */
import { reduceMotion, easeInOutQuad, setAttr } from '../../kit.ts';
import { Track, type TrackContext } from './track.ts';

/** a scale and a lift (px) */
export interface Lift { s: number; y: number }
/** a segment of the compute ring: its length, the circle's, where it starts */
export interface Seg { c: SVGElement; L: number; C: number; at: number }
/** a machine being let go */
export interface Unwind { id: string; press: SVGElement; segs: Seg[]; ap: number; run: boolean; wait?: number }
/** a machine tapped without a menu */
export interface Boop { id: string; press: SVGElement; ap: number; base: Lift }

/** the scale and lift it has now (from its computed style) */
function scaleOf(press: Element | null): Lift {
  const m = press && /matrix\(([^)]+)\)/.exec(getComputedStyle(press).transform);
  const v = m ? m[1].split(',').map(Number) : [1, 0, 0, 1, 0, 0];
  return { s: v[0], y: v[5] };
}

/** the transform e (0 … 1) of the way from b to the lift */
function lift(b: Lift, e: number): string {
  const L = SelectTrack.LIFT;
  return `translateY(${(b.y + (L.y - b.y) * e).toFixed(2)}px) scale(${(b.s + (L.s - b.s) * e).toFixed(4)})`;
}

export class SelectTrack extends Track {
  static override readonly key = 'select';
  /** how long the ring takes to build, and to unwind (ms) */
  static readonly BUILD_MS = 230;
  static readonly UNWIND_MS = 200;
  /** the chosen machine grows to this while its ring builds */
  static readonly LIFT: Lift = { s: 1.07, y: -2 };

  // the selected machine
  id: string | null = null;
  ap = 1; // how far its ring has built (0 … 1)
  landed = true;
  retap = false; // the same machine selected again
  /** the part that grows */
  press: SVGElement | null = null;
  /** its ring */
  segs: Seg[] = [];
  /** where its growth starts */
  base: Lift | null = null;
  /** machines being let go */
  unw: Unwind[] = [];
  /** machines tapped without a menu: they grow, land and let go again */
  boop: Boop[] = [];

  constructor(ctx: TrackContext) {
    super(ctx);
    this.bus.on('selected', ({ id }) => this.selectFrom(id));
    this.bus.on('poked', ({ id }) => this.bounce(id));
  }

  bounce(id: string): void {
    const el = this.map.nodeEl(id), press = el && el.querySelector<SVGElement>('.press');
    if (!press) return;
    if (reduceMotion) { this.bus.emit('bounce:landed', { id }); return; }
    for (const list of [this.boop, this.unw]) for (let i = list.length - 1; i >= 0; i--) if (list[i].id === id) { if (list === this.unw) this.unwound(list[i]); list.splice(i, 1); }
    const base = scaleOf(press);
    press.style.transition = 'none';
    this.boop.push({ id, press, ap: 0, base });
  }

  /**
   * where the machine's growth starts: read when it is selected, before it is drawn selected
   */
  selectFrom(id: string): void {
    this.base = scaleOf(this.map.nodeEl(id)?.querySelector('.press') ?? null);
    if (this.id === id) Object.assign(this, { ap: 0, landed: false, retap: true }); // the same machine again
  }

  selParts(id: string): void {
    const el = this.map.nodeEl(id);
    this.press = el && el.querySelector<SVGElement>('.press');
    this.segs = el ? [...el.querySelectorAll<SVGElement>('.cseg')].map((c, i) => {
      const [L, C] = c.getAttribute('stroke-dasharray')!.split(' ').map(Number);
      return { c, L, C, at: (i * C) / 3 + (C / 3 - L) / 2 }; // segment i starts after its share of the gap
    }) : [];
  }

  selRestore(): void {
    if (this.press) this.press.style.transform = '';
    for (const g of this.segs) { g.c.setAttribute('stroke-dasharray', `${g.L} ${g.C}`); g.c.style.opacity = ''; }
  }

  /**
   * the ring's segments drawn up to e (0 … 1 of the circle, from the top, clockwise)
   */
  drawSegs(segs: Seg[], e: number, done: boolean): void {
    for (const g of segs) {
      const vis = done ? g.L : Math.max(0, Math.min(g.L, e * g.C - g.at));
      setAttr(g.c, 'stroke-dasharray', `${done ? g.L : vis.toFixed(2)} ${g.C}`);
      const op = vis < 0.4 ? '0' : ''; // no round-cap dot before it starts
      if (g.c.style.opacity !== op) g.c.style.opacity = op;
    }
  }

  unwound(u: Unwind): void {
    u.press.style.transform = ''; u.press.style.transition = '';
    for (const g of u.segs) { g.c.setAttribute('stroke-dasharray', `${g.L} ${g.C}`); g.c.style.opacity = ''; g.c.style.display = ''; }
  }

  // the selected machine is let go: its ring unwinds from where it got to
  letGo(): void {
    const press = this.press;
    if (!this.id || !press || !press.isConnected || reduceMotion) { this.selRestore(); return; }
    const run = (press.parentNode as Element).classList.contains('run');
    if (run) for (const g of this.segs) g.c.style.display = 'block'; // it is no longer selected: keep the ring up while it unwinds
    press.style.transition = 'none'; // shrink exactly in step with the ring, not on the CSS spring
    this.unw.push({ id: this.id, press, segs: this.segs, ap: Math.min(1, this.ap), run });
  }

  override step(dt: number): void {
    const { BUILD_MS, UNWIND_MS } = SelectTrack, UNW = this.unw, BOOP = this.boop;
    const sel = this.state.view.selected, id = sel && this.map.graph!.byId[sel] ? sel : null;
    if (id !== this.id) {
      this.letGo();
      // picked again while it was still unwinding: build on from there
      const k = UNW.findIndex((u) => u.id === id);
      const ap = k >= 0 ? UNW[k].ap : 0;
      if (k >= 0) { this.unwound(UNW[k]); UNW.splice(k, 1); }
      Object.assign(this, { id, ap, landed: false, retap: false, press: null, segs: [] });
      if (id) { if (!this.base) this.base = { s: 1, y: 0 }; this.selParts(id); }
    }
    // a bounce: grow as if selected, squash at the top, hold for the squash, then let go
    for (let i = BOOP.length - 1; i >= 0; i--) {
      const b = BOOP[i];
      if (!b.press.isConnected) { BOOP.splice(i, 1); continue; }
      b.ap = Math.min(1, b.ap + dt / BUILD_MS);
      b.press.style.transform = lift(b.base, easeInOutQuad(b.ap));
      if (b.ap >= 1) { BOOP.splice(i, 1); this.bus.emit('bounce:landed', { id: b.id }); UNW.push({ id: b.id, press: b.press, segs: [], ap: 1, run: false, wait: 320 }); }
    }
    for (let i = UNW.length - 1; i >= 0; i--) {
      const u = UNW[i];
      if (!u.press.isConnected) { UNW.splice(i, 1); continue; }
      if (u.wait !== undefined && u.wait > 0) { u.wait -= dt; continue; }
      u.ap = Math.max(0, u.ap - dt / UNWIND_MS);
      const e = easeInOutQuad(u.ap);
      if (u.run) this.drawSegs(u.segs, e, false);
      u.press.style.transform = lift({ s: 1, y: 0 }, e);
      if (u.ap <= 0) { this.unwound(u); UNW.splice(i, 1); }
    }
    if (!id) return;
    if (this.press && !this.press.isConnected) { this.selParts(id); this.ap = 1; this.landed = true; } // the map was redrawn
    if (reduceMotion) { if (!this.landed) { this.landed = true; this.selRestore(); } return; }
    if (this.ap < 1) this.ap = Math.min(1, this.ap + dt / BUILD_MS);
    const e = easeInOutQuad(this.ap);
    this.drawSegs(this.segs, e, this.ap >= 1); // the ring: each segment draws in once the sweep reaches it
    // the machine grows with it, unless a finger is pressing it down (CSS sinks it then)
    if (this.press) {
      const tf = (this.press.parentNode as Element).hasAttribute('data-pressed') ? '' : lift(this.base || { s: 1, y: 0 }, e);
      if (this.press.style.transform !== tf) this.press.style.transform = tf;
    }
    if (!this.landed && this.ap >= 1) { this.landed = true; this.bus.emit('select:landed', { id, again: this.retap }); }
  }
}
