/* One-shot effects on the map: they show what has happened, and listen for it on the bus. Nothing here
 * changes the game; the one state they write is pending: what the map still holds back while an effect is on
 * its way (a worm flying to a machine keeps it clean on the map until the dot lands).
 *   engine:changed     captures (a red dot travels along the links, then the hit), discovery, rising icons,
 *                      compute earned now and then
 *   skill:ran          radar rings, probes (a machine's holes show when its probe lands), a miss, icons
 *   selected · poked · swipe:picked · linked     a machine takes weight: a squash and a wave
 *   order:given        a wave on the target
 *   opening:*          the first machine's marks, and the first infection's impact */
import { $, esc, fmt1, reduceMotion, now, svgEl, tween, easeOut, easeGentle, easeInOut, easeBack, SVGNS } from '../kit.js';
import { shapeOf } from '../graph.js';

/** @typedef {import('../types').NodeId} NodeId */

/* small SVG glyphs for the rising icons, drawn in a 20 × 20 box centred on 0,0 */
/** @type {Record<string, { bg: string, fg: string, d: string }>} */
const GLYPH = {
  infect: { bg: '#D7263D', fg: '#fff', d: '<path d="M0-6v12M-6 0h12" stroke-width="2.6"/>' },
  detect: { bg: '#FFC233', fg: '#0A0B0D', d: '<path d="M0-6v6" stroke-width="2.8"/><circle cx="0" cy="5" r="1.6" fill="#0A0B0D" stroke="none"/>' },
  isolate: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<rect x="-5" y="-1" width="10" height="7" rx="1.5"/><path d="M-3-1v-2.5a3 3 0 016 0V-1"/>' },
  clean: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<path d="M-5 0l3.5 3.5L5.5-4" stroke-width="2.4"/>' },
  patch: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<path d="M0-6l6 2.5v3.5c0 3.5-2.6 5.6-6 6.5-3.4-.9-6-3-6-6.5v-3.5z"/>' },
  board: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<path d="M0 6V-1M-4.5-5.5a6.5 6.5 0 000 9M4.5-5.5a6.5 6.5 0 010 9"/><circle cx="0" cy="-1" r="1.6" fill="#0A0B0D" stroke="none"/>' },
  mutate: { bg: '#FF4D5E', fg: '#0A0B0D', d: '<path d="M5-2.5A5.5 5.5 0 00-5-1M-5 2.5A5.5 5.5 0 005 1M5-6v4h-4M-5 6V2h4"/>' },
  learn: { bg: '#FF4D5E', fg: '#0A0B0D', d: '<path d="M-3 3.5h6M-2 6h4M0-6.5a4.5 4.5 0 00-2.8 8V3h5.6V1.5A4.5 4.5 0 000-6.5z"/>' },
  hush: { bg: '#FF4D5E', fg: '#0A0B0D', d: '<path d="M0-6v11M-4 1l4 4 4-4" stroke-width="2.4"/>' },
  notice: { bg: '#FFC233', fg: '#0A0B0D', d: '<path d="M-6.5 0C-4.6-3.4-2.4-4.6 0-4.6S4.6-3.4 6.5 0C4.6 3.4 2.4 4.6 0 4.6S-4.6 3.4-6.5 0z"/><circle r="1.8" fill="#0A0B0D" stroke="none"/>' },
  fail: { bg: '#3A3F48', fg: '#E8E6E3', d: '<path d="M-3.6-3.6l7.2 7.2M3.6-3.6l-7.2 7.2" stroke-width="2.4"/>' },
};

export class Effects {
  static key = /** @type {const} */ ('fx');
  static needs = /** @type {const} */ (['state', 'bus', 'map']);
  /* Icons that land on the same machine at the same time sit side by side: their offsets, first slot first. */
  static SLOTS = [0, 30, -30, 60, -60];
  /** each machine shows the compute it earned every EARN_GAP[0] to EARN_GAP[1] in-game days */
  static EARN_GAP = [3, 6];

  /** @param {Pick<import('../types').Parts, 'state' | 'bus' | 'map'>} deps */
  constructor({ state, bus, map }) {
    this.state = state;
    this.bus = bus;
    this.map = map;
    this.alive = true;
    this.lastShake = 0;
    /** @type {NodeId | null} the machine the player picked to infect (a stronger hit when it lands) */
    this.playerCap = null;
    this.capLanding = 0; // when the last capture of this change lands
    this.lastEarned = 0;
    /** @type {Record<NodeId, Set<number>>} the slots in use above each machine */
    this.popSlots = {};
    /** @type {Record<NodeId, number>} compute each machine earned and has not shown yet */
    this.bank = {};
    /** @type {Record<NodeId, number>} the day each machine shows it next */
    this.nextEarn = {};
    /** @type {Element[] | null} the first machine's marks (a pulse and a ring) */
    this.firstMarks = null;
    /** @type {NodeId | null} */
    this.firstId = null;

    /* ---------- what sets them off ---------- */
    bus.on('engine:changed', ({ captured, discovered, marks }) => {
      const t = now();
      this.capLanding = 0;
      for (const c of captured) this.landCapture(state.sim.nodes[c.id], t);
      // newly known machines appear, after a capture next door has landed; radar waves reveal their own
      for (const id of discovered) if (state.pending.known[id] === undefined) this.revealAt(id, Math.max(t, this.capLanding) + 120);
      for (const m of marks) this.pop(m.id, m.kind);
      this.earnPops();
    });
    bus.on('skill:ran', ({ o, outcome, src, found, scanned }) => {
      if (outcome === 'failed' || outcome === 'gone') this.pop(src, 'fail');
      if (o.skill === 'research') this.pop(src, 'learn');
      if (outcome === 'infected' && o.target) this.playerCap = o.target; // your own pick: a stronger hit
      if (outcome === 'failed' && o.target) this.missFx(src, o.target);
      if (o.skill === 'recon') this.radarFx(src, found);
      if (o.skill === 'scan') this.probeFx(src, scanned);
    });
    bus.on('lowered', ({ id }) => this.pop(id, 'hush'));
    bus.on('select:landed', ({ id, again }) => this.landFx(id, again));
    bus.on('bounce:landed', ({ id }) => this.landFx(id, false));
    bus.on('swipe:picked', ({ id }) => this.landFx(id, true));
    bus.on('linked', ({ board }) => this.landFx(board, false));
    bus.on('order:given', ({ target }) => { const gn = map.byId(target); if (gn) { const R = map.ringR(gn); this.fxRing(gn.x, gn.y, R, R + 22, 'sel-wave', 480, 2); } });
    bus.on('opening:aim', ({ id }) => this.markFirst(id, true));
    bus.on('opening:dropped', () => this.unmarkFirst());
    bus.on('opening:landed', ({ id }) => this.landFirst(id));
    // the game began without the glow landing (a replay posts the recorded begin): the first copy lands now
    bus.on('begun', () => { for (const [id, at] of Object.entries(state.pending.cap)) if (at === Infinity) this.landFirst(id); });
    bus.on('map:mounted', () => { if (this.firstMarks) this.markFirst(this.firstId, false); });
  }

  /**
   * a ring that grows from r0 to r1 and fades
   * @param {number} x @param {number} y @param {number} r0 @param {number} r1 @param {string} cls @param {number} ms
   * @param {number} [w] its stroke at the start @param {(t: number) => number} [ease]
   */
  fxRing(x, y, r0, r1, cls, ms, w = 3, ease = easeOut) {
    const L = this.map.layer('fx');
    if (!L || reduceMotion) return;
    const c = svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: r0, class: 'tring ' + cls, 'stroke-width': w });
    L.appendChild(c);
    tween(ms, (t) => { c.setAttribute('r', (r0 + (r1 - r0) * t).toFixed(1)); c.setAttribute('stroke-width', (w * (1 - t) + 0.2).toFixed(2)); c.setAttribute('opacity', (1 - t).toFixed(3)); }, ease).then(() => c.remove());
  }

  /** @param {number} x @param {number} y @param {number} count */
  fxSparks(x, y, count) {
    const L = this.map.layer('fx');
    if (!L || reduceMotion) return;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4, d = 28 + Math.random() * 34;
      const p = svgEl('circle', { cx: x, cy: y, r: (1.6 + Math.random() * 2).toFixed(1), class: 'tspark blood' });
      L.appendChild(p);
      tween(480 + Math.random() * 240, (t) => { p.setAttribute('cx', (x + Math.cos(a) * d * t).toFixed(1)); p.setAttribute('cy', (y + Math.sin(a) * d * t + 10 * t * t).toFixed(1)); p.setAttribute('opacity', (1 - t).toFixed(3)); }).then(() => p.remove());
    }
  }

  /**
   * a dot along a path of machines; resolves when it arrives (graph units per second)
   * @param {NodeId[]} ids @param {string} cls @param {string} trail @param {number} speed @param {number} r
   * @returns {{ ms: number, done: Promise<void> }}
   */
  fxTravel(ids, cls, trail, speed, r) {
    const pts = ids.map((id) => this.map.byId(id)).filter(Boolean);
    let total = 0;
    /** @type {Array<{ a: { x: number, y: number }, b: { x: number, y: number }, l: number, s: number }>} the legs: from, to, length, where it starts */
    const segs = [];
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); segs.push({ a: pts[i - 1], b: pts[i], l, s: total }); total += l; }
    const ms = Math.max(320, Math.min(1300, (total / speed) * 1000));
    const L = this.map.layer('fx');
    if (!L || reduceMotion || !segs.length) return { ms: 0, done: Promise.resolve() };
    const dot = svgEl('circle', { class: cls, r, cx: pts[0].x, cy: pts[0].y });
    L.appendChild(dot);
    let last = 0;
    const done = tween(ms, (t) => {
      const d = t * total, sg = segs.find((s) => d <= s.s + s.l) || segs[segs.length - 1];
      const u = sg.l ? Math.min(1, (d - sg.s) / sg.l) : 1;
      const x = sg.a.x + (sg.b.x - sg.a.x) * u, y = sg.a.y + (sg.b.y - sg.a.y) * u;
      dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1));
      if (t - last > 0.05) { last = t; const tr = svgEl('circle', { class: trail, cx: x.toFixed(1), cy: y.toFixed(1), r: (r * 0.7).toFixed(1) }); L.appendChild(tr); setTimeout(() => tr.remove(), 500); }
    }, easeInOut).then(() => dot.remove());
    return { ms, done };
  }

  /**
   * squash or pop a machine's icon (scale relative to its own)
   * @param {NodeId} id @param {number} ms @param {(t: number) => number} k the scale at t (0 … 1)
   * @returns {Promise<void>}
   */
  fxIcon(id, ms, k) {
    const el = this.map.nodeEl(id), gn = this.map.byId(id);
    if (!el || !gn || reduceMotion) return Promise.resolve();
    const icon = el.querySelector('.icon'), s = shapeOf(gn.icon).scale;
    return tween(ms, (t) => icon.setAttribute('transform', `scale(${(s * k(t)).toFixed(3)})`), (t) => t).then(() => icon.setAttribute('transform', `scale(${s})`));
  }

  /** @param {boolean} strong */
  fxShake(strong) {
    const el = $('#game');
    if (!el || reduceMotion || now() - this.lastShake < 900) return;
    this.lastShake = now();
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    if (strong) { el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 700); }
  }

  /**
   * the machine takes the ring's weight: a squash from the ground up, a faint wave, a tick on phones
   * @param {NodeId} id @param {boolean} light
   */
  landFx(id, light) {
    const el = this.map.nodeEl(id), gn = this.map.byId(id);
    if (!el || !gn) return;
    const land = el.querySelector('.land'), k = light ? 0.6 : 1;
    if (land && land.animate) land.animate([
      { transform: 'scale(1, 1)' },
      { transform: `scale(${1 + 0.13 * k}, ${1 - 0.17 * k})`, offset: 0.25 },
      { transform: `scale(${1 - 0.05 * k}, ${1 + 0.08 * k})`, offset: 0.55 },
      { transform: `scale(${1 + 0.02 * k}, ${1 - 0.02 * k})`, offset: 0.8 },
      { transform: 'scale(1, 1)' },
    ], { duration: 460, easing: 'ease-out' });
    const R = this.map.ringR(gn);
    this.fxRing(gn.x, gn.y, R, R + 22 * k + 6, 'sel-wave', 520, 2);
  }

  /**
   * a machine captured: the worm travels there from the copy it came from, then the hit
   * @param {{ id: NodeId, parent?: NodeId | null }} n the engine's node @param {number} t now
   */
  landCapture(n, t) {
    const id = n.id, player = this.playerCap === id;
    if (player) this.playerCap = null;
    const path = n.parent && n.parent !== id ? this.map.path(n.parent, id) : null;
    const hit = () => { if (this.alive) this.captureFx(id, player); };
    if (path && path.length > 1 && !reduceMotion) {
      const fl = this.fxTravel(path, 'tpkt', 'ttrail', 520, 5);
      this.state.pending.cap[id] = t + fl.ms;
      this.capLanding = Math.max(this.capLanding, t + fl.ms);
      fl.done.then(hit);
    } else hit();
  }

  /** @param {NodeId} id @param {boolean} player @param {boolean} [first] */
  captureFx(id, player, first) {
    const gn = this.map.byId(id);
    if (!gn) return;
    const r = shapeOf(gn.icon).r;
    this.fxRing(gn.x, gn.y, r, r * (first ? 5 : 4), 'blood', first ? 800 : 760, first ? 6 : 5);
    this.fxRing(gn.x, gn.y, r, r * (first ? 3 : 2.6), 'flash', first ? 450 : 420, first ? 3 : 2.5);
    this.fxSparks(gn.x, gn.y, first ? 16 : player ? 14 : 9);
    this.fxIcon(id, 240, (t) => 1 + 0.25 * Math.sin(t * Math.PI));
    this.fxShake(player);
    this.pop(id, 'infect');
  }

  /**
   * the first machine: a still ring and a pulse behind it, until the glow lands (drawn again on a new layout)
   * @param {NodeId} id @param {boolean} appear
   */
  markFirst(id, appear) {
    this.unmarkFirst();
    const gn = this.map.byId(id), el = this.map.nodeEl(id);
    if (!gn || !el) return;
    this.firstId = id;
    const sh = shapeOf(gn.icon), R = sh.r + 12;
    const pulse = svgEl('circle', { class: 'tpulse', r: sh.r.toFixed(1) });
    el.insertBefore(pulse, el.firstChild);
    const ring = svgEl('circle', { class: 'taim', cx: gn.x, cy: gn.y, r: R.toFixed(1) });
    this.map.layer('fx').appendChild(ring);
    if (appear && !reduceMotion) ring.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    this.firstMarks = [pulse, ring];
  }

  unmarkFirst() { if (this.firstMarks) this.firstMarks.forEach((el) => el.remove()); this.firstMarks = null; }

  /**
   * impact: the machine is taken; its hole is used up; for an AI-worm, what it sees appears around it
   * @param {NodeId} id
   */
  landFirst(id) {
    const { state } = this;
    const el = this.map.nodeEl(id), gn = this.map.byId(id), L = this.map.layer('fx');
    const holes = el && el.querySelector('.cves');
    if (holes && holes.childNodes.length && L && !reduceMotion) {
      const ghost = /** @type {Element} */ (holes.cloneNode(true));
      ghost.setAttribute('transform', `translate(${gn.x.toFixed(1)} ${gn.y.toFixed(1)})`);
      L.appendChild(ghost);
      tween(300, (t) => ghost.setAttribute('opacity', (1 - t).toFixed(2))).then(() => ghost.remove());
    }
    delete state.pending.cap[id];
    this.captureFx(id, true, true);
    if (!state.sim.ai) return;
    const t = now();
    for (const k of Object.keys(state.pending.known)) {
      if (state.pending.known[k] !== Infinity) continue;
      const g = this.map.byId(k), d = g ? Math.hypot(g.x - gn.x, g.y - gn.y) : 0;
      this.revealAt(k, t + (reduceMotion ? 0 : 350 + Math.min(900, d * 1.6)));
    }
  }

  /** the map shows the machine from at on (a time of now()) @param {NodeId} id @param {number} at */
  revealAt(id, at) {
    this.state.pending.known[id] = at;
    setTimeout(() => { if (this.alive) this.revealFx(id); }, Math.max(0, at - now()));
  }

  /** @param {NodeId} id */
  revealFx(id) {
    const gn = this.map.byId(id);
    if (!gn) return;
    this.fxRing(gn.x, gn.y, shapeOf(gn.icon).r, shapeOf(gn.icon).r * 2.4, 'flash', 480, 2.5);
    this.fxIcon(id, 460, (t) => easeBack(t) * 0.7 + 0.3);
    const lbl = this.map.nodeEl(id) && this.map.nodeEl(id).querySelector('.nlabel');
    if (lbl && !reduceMotion) lbl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 120, fill: 'backwards' });
  }

  /**
   * discovery: radar rings from the copy; each new machine flips when the wave reaches it
   * @param {NodeId} src @param {NodeId[]} ids
   */
  radarFx(src, ids) {
    const s = this.map.byId(src);
    if (!s) return;
    const r0 = shapeOf(s.icon).r, t = now(), SWEEP = 2600;
    const dist = (/** @type {NodeId} */ id) => { const g = this.map.byId(id); return g ? Math.hypot(g.x - s.x, g.y - s.y) : 0; };
    const far = Math.max(160, ...ids.map(dist)) + 60;
    this.fxRing(s.x, s.y, r0, r0 * 2.2, 'blood', 500, 4);
    for (let i = 0; i < 3; i++) setTimeout(() => { if (this.alive) this.fxRing(s.x, s.y, r0, far, 'radar', SWEEP, 3, easeGentle); }, i * 420);
    for (const id of ids) {
      const x = Math.max(0, Math.min(0.999, (dist(id) - r0) / (far - r0)));
      this.revealAt(id, t + (reduceMotion ? 0 : SWEEP * (1 - Math.sqrt(1 - x))));
    }
  }

  /**
   * scanning: a probe to every machine in reach; its holes show when the probe lands
   * @param {NodeId} src @param {NodeId[]} ids
   */
  probeFx(src, ids) {
    const s = this.map.byId(src);
    if (!s) return;
    this.fxRing(s.x, s.y, shapeOf(s.icon).r, shapeOf(s.icon).r * 2.2, 'blood', 500, 4);
    const t = now(), gap = Math.min(90, 900 / Math.max(1, ids.length));
    ids.forEach((id, i) => {
      const path = this.map.path(src, id);
      if (!path || path.length < 2) return;
      const len = path.slice(1).reduce((a, x, k) => { const p = this.map.byId(path[k]), q = this.map.byId(x); return a + Math.hypot(q.x - p.x, q.y - p.y); }, 0);
      const ms = reduceMotion ? 0 : Math.max(320, Math.min(1300, (len / 420) * 1000));
      this.state.pending.scan[id] = t + i * gap + ms;
      setTimeout(() => {
        if (!this.alive) return;
        this.fxTravel(path, 'tprobe', 'tptrail', 420, 3.5).done.then(() => { if (this.alive) this.scanHitFx(id); });
      }, i * gap);
    });
  }

  /** @param {NodeId} id */
  scanHitFx(id) {
    const gn = this.map.byId(id), el = this.map.nodeEl(id);
    if (!gn || !el) return;
    const r = shapeOf(gn.icon).r, pip = el.querySelector('.cves circle');
    if (pip) this.fxRing(gn.x + +pip.getAttribute('cx'), gn.y + +pip.getAttribute('cy'), 3, 20, 'hole', 650, 2);
    else this.fxRing(gn.x, gn.y, r * 0.8, r * 1.8, 'soft', 450, 1.5);
  }

  /**
   * a failed exploit: the dot bounces off
   * @param {NodeId} src @param {NodeId} tid
   */
  missFx(src, tid) {
    const path = this.map.path(src, tid);
    if (!path || path.length < 2) return;
    this.fxTravel(path, 'tpkt', 'ttrail', 520, 5).done.then(() => {
      if (!this.alive) return;
      const gn = this.map.byId(tid), r = shapeOf(gn.icon).r;
      this.fxRing(gn.x, gn.y, r, r * 1.9, 'soft', 500, 2);
      const el = this.map.nodeEl(tid);
      if (el && !reduceMotion) el.querySelector('.icon').animate([{ translate: '0 0' }, { translate: '-4px 0' }, { translate: '4px 0' }, { translate: '-2px 0' }, { translate: '0 0' }], { duration: 380 });
    });
  }

  /* ---------- rising icons instead of a log ---------- */
  /**
   * an icon rising from a machine (a GLYPH, or earn: the compute it earned)
   * @param {NodeId} id @param {string} kind @param {string} [text] what earn shows
   */
  pop(id, kind, text) {
    if (!this.alive || !this.map.graph) return;
    const gn = this.map.byId(id);
    const layer = $('#pops');
    if (!gn || !layer) return;
    const used = (this.popSlots[id] = this.popSlots[id] || new Set());
    const SLOTS = Effects.SLOTS;
    const slot = SLOTS.findIndex((_, i) => !used.has(i));
    if (slot < 0) return; // already busy: skip rather than pile up
    used.add(slot);
    setTimeout(() => used.delete(slot), 1300);
    const sh = shapeOf(gn.icon);
    const dx = SLOTS[slot];
    const outer = document.createElementNS(SVGNS, 'g');
    outer.setAttribute('transform', `translate(${(gn.x + dx).toFixed(1)} ${(gn.y - sh.r - 16).toFixed(1)})`);
    const inner = document.createElementNS(SVGNS, 'g');
    inner.setAttribute('class', 'pop' + (reduceMotion ? ' still' : ''));
    if (kind === 'earn') {
      inner.innerHTML = `<g class="pop-earn"><path transform="translate(-14 -7) scale(.6)" d="M13 2L4 14h7l-1 8 9-12h-7z"/><text x="0" y="4">+${esc(text)}</text></g>`;
    } else {
      const gl = GLYPH[kind];
      inner.innerHTML = `<circle r="10" ${kind === 'infect' ? 'class="cap-fill"' : `fill="${gl.bg}"`}/><g fill="none" stroke="${gl.fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${gl.d}</g>`;
    }
    outer.appendChild(inner);
    layer.appendChild(outer);
    setTimeout(() => outer.remove(), 2300);
  }

  /* Compute notifications: every machine banks its share of the compute earned and shows it
   * now and then, each on its own random clock (every 3–6 in-game days, EARN_GAP), so they never fire
   * all at once. The amounts add up to the total top left. */
  /** days until a machine shows its compute again */
  nextGap() { const [lo, hi] = Effects.EARN_GAP; return lo + Math.random() * (hi - lo); }

  earnPops() {
    const sim = this.state.sim, { bank, nextEarn } = this;
    const act = sim.activeNodes();
    const earned = sim.compute.earned;
    const dE = earned - this.lastEarned;
    this.lastEarned = earned;
    const total = act.reduce((a, n) => a + sim.usedCU(n), 0);
    for (const n of act) {
      const u = sim.usedCU(n);
      if (dE > 0 && total > 0) bank[n.id] = (bank[n.id] || 0) + (dE * u) / total;
      if (nextEarn[n.id] === undefined) nextEarn[n.id] = sim.day + Math.random() * Effects.EARN_GAP[1]; // new copy: first pop at a random moment
      if (sim.day >= nextEarn[n.id]) {
        const b = bank[n.id] || 0;
        if (b >= 0.5) { this.pop(n.id, 'earn', fmt1(b >= 10 ? Math.round(b) : b)); bank[n.id] = 0; }
        nextEarn[n.id] = sim.day + this.nextGap();
      }
    }
    // machines that were cleaned or isolated start over if they are taken again
    for (const id of Object.keys(nextEarn)) if (!sim.active(sim.nodes[id])) { delete nextEarn[id]; delete bank[id]; }
  }

  dispose() { this.alive = false; }
}
