/* Track zoom: into a copy (the inside mode) and back out. The map's viewBox closes in on the copy, slowly at
 * first, then faster, as if reaching into it, while the copy glides to the middle of the screen. Everything else
 * fades (--zf), the copy last (--zn). The inside (#inside, drawn by render.js) shows through the copy's ring, a
 * circle that grows with the zoom until it passes every corner of the screen. Out is the same, backwards. It
 * says zoom:start and zoom:end; in between the zoom mode is on the stack (the game waits, no gestures). */
import { $, reduceMotion, easeInOutQuad, smooth } from '../../kit.js';
import { Track } from './track.js';

export class ZoomTrack extends Track {
  static key = 'zoom';
  /** how long the zoom into a copy takes (ms) */
  static ZOOM_IN = 760;
  /** how long the zoom back out takes (ms) */
  static ZOOM_OUT = 520;

  /** @param {import('./track.js').TrackContext} ctx */
  constructor(ctx) {
    super(ctx);
    /** @type {string | null} the copy zoomed into */
    this.id = null;
    this.p = 0; // how far the zoom has got (0 … 1)
    this.dir = 0; // 1 in, -1 out
    this.x = 0; // the copy on the screen (relative to the game), at the map's own scale
    this.y = 0;
    this.dx = 0; // the way from there to the middle
    this.dy = 0;
    this.k = 1; // the map's own scale (pixels per map unit)
    this.r = 1; // the copy's ring there (pixels)
    this.S = 0; // how far the map zooms at the end
    this.drawn = -1; // the p last drawn
  }

  /** @param {number} dt */
  step(dt) {
    const want = this.state.view.inside;
    if (want && !this.id) this.start(want);
    else if (this.id && want !== this.id) this.dir = -1; // out (to go into another copy, out first)
    if (!this.id) return;
    this.p = reduceMotion ? (this.dir > 0 ? 1 : 0) : Math.max(0, Math.min(1, this.p + (this.dir * dt) / (this.dir > 0 ? ZoomTrack.ZOOM_IN : ZoomTrack.ZOOM_OUT)));
    if (this.p <= 0 && this.dir < 0) { this.end(); return; }
    if (this.p !== this.drawn) this.apply(); // inside, the zoom stands still: nothing to write
  }

  /** @param {string} id */
  start(id) {
    if (!this.map.graph.byId[id]) return;
    Object.assign(this, { id, p: 0, dir: 1 });
    this.measure();
    $('#game').classList.add('zooming');
    this.bus.emit('zoom:start', { id });
  }

  // where the copy is on the screen (relative to the game) at the map's own scale, the way to the middle, its
  // ring there, and how far the map must zoom for the ring to pass the corners
  measure() {
    const { map } = this;
    const gn = map.graph.byId[this.id], gm = $('#game').getBoundingClientRect(), st = $('.stage').getBoundingClientRect();
    const svg = $('#graph'), vb = svg.getAttribute('viewBox');
    svg.setAttribute('viewBox', `0 0 ${map.graph.W} ${map.graph.H}`); // measured on the whole map
    const p = map.stagePt(gn.x, gn.y);
    svg.setAttribute('viewBox', vb);
    const x = st.left - gm.left + p.x, y = st.top - gm.top + p.y, r = map.ringR(gn) * p.k;
    const far = Math.hypot(gm.width / 2, gm.height / 2);
    Object.assign(this, { x, y, dx: gm.width / 2 - x, dy: gm.height / 2 - y, k: p.k, r, S: Math.max(3, (far / r) * 1.15), drawn: -1 });
  }

  apply() {
    const { map } = this;
    const svg = $('#graph'), gn = map.graph.byId[this.id], el = map.nodeEl(this.id), inside = $('#inside');
    if (!svg || !gn) return;
    this.drawn = this.p;
    if (el && !el.hasAttribute('data-zoom')) el.setAttribute('data-zoom', '');
    const s = Math.exp(Math.log(this.S) * this.p * this.p), e = easeInOutQuad(this.p), W = map.graph.W, H = map.graph.H;
    // the copy, s times larger, at its spot moved e of the way to the middle
    const vx = gn.x - gn.x / s - (this.dx * e) / (this.k * s), vy = gn.y - gn.y / s - (this.dy * e) / (this.k * s);
    svg.setAttribute('viewBox', `${vx.toFixed(2)} ${vy.toFixed(2)} ${(W / s).toFixed(2)} ${(H / s).toFixed(2)}`);
    $('#game').style.setProperty('--zf', smooth(0, 0.45, this.p).toFixed(3));
    $('#game').style.setProperty('--zn', smooth(0.7, 1, this.p).toFixed(3));
    if (inside) {
      const open = this.p >= 1;
      inside.style.clipPath = open ? 'none' : `circle(${Math.max(0, (this.r - 3) * s).toFixed(1)}px at ${(this.x + this.dx * e).toFixed(1)}px ${(this.y + this.dy * e).toFixed(1)}px)`;
      inside.style.opacity = smooth(0.42, 0.78, this.p).toFixed(3);
      inside.classList.toggle('open', open);
    }
  }

  /** the map as it was; returns the copy that was zoomed into @returns {string | null} */
  reset() {
    const svg = $('#graph'), el = this.id && this.map.nodeEl(this.id), gm = $('#game');
    if (svg && this.map.graph) svg.setAttribute('viewBox', `0 0 ${this.map.graph.W} ${this.map.graph.H}`);
    if (el) el.removeAttribute('data-zoom');
    if (gm) { gm.classList.remove('zooming'); gm.style.removeProperty('--zf'); gm.style.removeProperty('--zn'); }
    const id = this.id;
    Object.assign(this, { id: null, p: 0, dir: 0, S: 0, drawn: -1 });
    return id;
  }

  end() { this.bus.emit('zoom:end', { id: this.reset() }); }

  // a new layout or size: measure again (and draw again)
  mounted() { if (this.id) this.measure(); }
  resized() { if (this.id) this.measure(); }

  dispose() { if (this.id) this.reset(); }
}
