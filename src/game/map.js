/* The map: the network as SVG (layout and markup), the current layout (graph) and its geometry: where a machine
 * is on the screen, which machine is under a point, the path along the links between two machines.
 * mount() lays the map out for the stage's shape; a new layout says 'map:mounted', a size that keeps the layout
 * says 'map:resized'. Nothing here changes the state. */
import { $, esc } from '../kit.js';
import { Graph, shapeOf, ICON_KEYS } from '../graph.js';

/** @typedef {import('../types').NodeId} NodeId */
/** @typedef {import('../types').Scenario} Scenario */
/** @typedef {import('../graph.js').GraphNode} GraphNode */

/* the compute ring: three segments from the top, clockwise; Low lights one, Medium two, High all three */
/** @param {number} R */
function ringSegs(R) {
  const C = 2 * Math.PI * R, gap = 8, L = C / 3 - gap, off = (gap / 2 / C) * 360;
  return [0, 1, 2].map((i) => `<circle class="cseg s${i}" r="${R.toFixed(1)}" transform="rotate(${(-90 + i * 120 + off).toFixed(1)})" stroke-dasharray="${L.toFixed(1)} ${C.toFixed(1)}"/>`).join('');
}

/* graph space for a stage of w × h pixels: bigger networks get more room */
/** @param {Scenario} scn @param {number} w @param {number} h */
function layoutFor(scn, w, h) {
  const aspect = w && h ? w / h : 1.8;
  const count = scn.nodes.length;
  const minH = count > 20 ? 500 : count > 12 ? 420 : 380;
  const H = Math.round(Math.min(560, Math.max(minH, h || 0)));
  const W = Math.round(H * Math.min(3.2, Math.max(1.3, aspect)));
  return Graph.build(scn, { W, H });
}

/** @param {import('../sim.js').Sim} sim @param {Graph} graph */
function graphSvg(sim, graph) {
  const clips = ICON_KEYS.map((k) => `<clipPath id="clip-${k}"><path d="${shapeOf(k).sil}"/></clipPath>`).join('');
  const edges = graph.edges.map((e, i) => {
    const a = graph.byId[e.a], b = graph.byId[e.b];
    return `<line class="edge ${e.type}" data-edge="${i}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`;
  }).join('');
  // network segments: dashed rounded boxes, the name on the top border
  const segs = graph.boxes.map((b) => `<g class="seg" data-seg="${b.seg}"><rect class="seg-box" x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" rx="16"/>
      <rect class="seg-tab" x="${(b.x + 12).toFixed(1)}" y="${(b.y - 7).toFixed(1)}" width="${b.lw.toFixed(1)}" height="14" rx="4"/>
      <text class="seg-label" x="${(b.x + 18).toFixed(1)}" y="${(b.y + 4).toFixed(1)}">${esc(b.name)}</text></g>`).join('');
  const nodes = graph.nodes.map((gn) => {
    const sh = shapeOf(gn.icon);
    const R = sh.r + MapView.ARC_GAP;
    return `<g class="nd clean" data-node="${gn.id}" transform="translate(${gn.x.toFixed(1)} ${gn.y.toFixed(1)})" role="button" tabindex="0" aria-label="${gn.id}">
        <circle class="hit" r="${(R + 10).toFixed(1)}"/>
        <circle class="sel-ring" r="${(R + 5).toFixed(1)}"/>
        <g class="press"><g class="land">
        <circle class="arc-track" r="${R.toFixed(1)}"/>
        ${ringSegs(R)}
        <g class="icon" transform="scale(${sh.scale})">
          <path class="body" d="${sh.sil}"/>
          <rect class="fill" clip-path="url(#clip-${gn.icon})" x="${-sh.ext}" y="${sh.bottom}" width="${2 * sh.ext}" height="0" data-top="${sh.top}" data-bottom="${sh.bottom}"/>
          <path class="outline" d="${sh.line}"/>
          <path class="detail" d="${sh.detail}"/>
        </g>
        </g></g>
        <circle class="fog-ring" r="15"/>
        <text class="unknown-mark" y="5">?</text>
        <g class="cves"></g>
        <text class="nlabel" x="${gn.label.dx.toFixed(1)}" y="${gn.label.dy.toFixed(1)}" text-anchor="${gn.label.anchor}">${esc(gn.id)}</text>
        <g class="badge wat" transform="translate(${(sh.r * 0.85).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M-4 0C-2.8-2.1-1.5-2.8 0-2.8S2.8-2.1 4 0C2.8 2.1 1.5 2.8 0 2.8S-2.8 2.1-4 0z"/></g>
        <g class="badge brn" transform="translate(${(sh.r * 0.85 + 15).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path transform="translate(-4.8 -4.6) scale(.4)" d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a3 3 0 00-3-1zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1"/></g>
        <g class="badge det" transform="translate(${(sh.r * 0.85).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M0-3.5v3.6M0 2.6v.4"/></g>
        <g class="badge low" transform="translate(${(-sh.r * 0.85).toFixed(1)} ${(sh.r * 0.85).toFixed(1)})"><circle r="7"/><path transform="translate(-5.4 -5.4) scale(.45)" d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/></g>
        <g class="badge adm" transform="translate(${(sh.r * 0.85).toFixed(1)} ${(sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M-4 3l-.8-5.2 2.6 1.9L0-4l2.2 3.7 2.6-1.9L4 3z"/></g>
        <g class="badge brd" transform="translate(${(-sh.r * 0.85).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M0 4V0M-2.8-3.2a4 4 0 000 5.4M2.8-3.2a4 4 0 010 5.4"/></g>
        ${gn.isRouter ? `<g class="badge fwb" transform="translate(${(-sh.r * 0.95).toFixed(1)} ${(sh.r * 0.8).toFixed(1)})"><circle r="9"/><path d="M0-5.6l4.4 1.7v2.9c0 2.9-1.9 4.8-4.4 5.9-2.5-1.1-4.4-3-4.4-5.9v-2.9z"/></g>` : ''}
      </g>`;
  }).join('');
  return `<svg id="graph" class="graph" viewBox="0 0 ${graph.W} ${graph.H}" preserveAspectRatio="xMidYMid meet" aria-label="Network graph">
      <defs>${clips}<radialGradient id="glowG"><stop offset="0" style="stop-color:var(--cap-light);stop-opacity:.9"/><stop offset=".5" style="stop-color:var(--cap);stop-opacity:.42"/><stop offset="1" style="stop-color:var(--cap);stop-opacity:0"/></radialGradient></defs>
      <g class="segs">${segs}</g><g class="edges">${edges}</g><g id="comm"></g><g id="orders"></g><g id="gest"></g><g class="nodes">${nodes}</g><g id="fx"></g><g id="bubbles"></g><g id="pops"></g></svg>`;
}

export class MapView {
  static key = /** @type {const} */ ('map');
  static needs = /** @type {const} */ (['state', 'bus']);
  /** the gap between a machine's icon and its compute ring (graph units) */
  static ARC_GAP = 7;
  /** how many segments of the compute ring each setting lights */
  static LIT = { low: 1, medium: 2, high: 3 };

  /** @param {Pick<import('../types').Parts, 'state' | 'bus'>} deps */
  constructor({ state, bus }) {
    this.state = state;
    this.bus = bus;
    /** the current layout (null until the first mount) @type {Graph | null} */
    this.graph = null;
    /** the stage's shape (width / height) the layout was made for */
    this.aspect = 0;
    /** the paths found in this layout ('a>b' → the machines along it; null: there is none) @type {Record<string, NodeId[] | null>} */
    this.paths = {};
    // the tables, also on the map itself (map.LIT, map.ARC_GAP)
    this.LIT = MapView.LIT;
    this.ARC_GAP = MapView.ARC_GAP;
  }

  // the map laid out for the stage's shape; again when the shape changes enough
  mount() {
    const wrap = $('#graph-wrap');
    if (!wrap) return;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (this.graph && (!w || !h || w < h)) return; // portrait: the rotate overlay is up; keep the old layout
    const a = w && h ? w / h : 1.8;
    if (this.graph && Math.abs(a - this.aspect) / this.aspect < 0.08) { this.bus.emit('map:resized'); return; }
    this.graph = layoutFor(this.state.sim.scn, w, h);
    this.aspect = a;
    this.paths = {};
    wrap.innerHTML = graphSvg(this.state.sim, this.graph);
    this.bus.emit('map:mounted');
  }

  /** a machine of the current layout (null: none, or no layout yet) @param {NodeId} id @returns {GraphNode | null} */
  byId(id) { return this.graph ? this.graph.byId[id] || null : null; }

  /* ---------- geometry ---------- */
  /** @param {NodeId} id @returns {SVGGElement | null} */
  nodeEl(id) { return document.querySelector(`#graph [data-node="${id}"]`); }
  /** @param {string} id @returns {SVGGElement | null} */
  layer(id) { return document.querySelector('#graph #' + id); } // fx, gest, orders, comm, bubbles, pops
  /** a machine's compute ring @param {Pick<GraphNode, 'icon'>} gn */
  ringR(gn) { return shapeOf(gn.icon).r + MapView.ARC_GAP; }
  // a point of the map in the stage's pixels (k: pixels per map unit), and a client point on the map
  /** @param {number} x @param {number} y */
  stagePt(x, y) {
    const m = /** @type {SVGSVGElement} */ ($('#graph')).getScreenCTM(), s = $('.stage').getBoundingClientRect();
    return { x: m.a * x + m.e - s.left, y: m.d * y + m.f - s.top, k: m.a };
  }
  /** @param {number} cx @param {number} cy */
  mapPt(cx, cy) {
    const svg = /** @type {SVGSVGElement} */ ($('#graph')), p = svg.createSVGPoint();
    p.x = cx; p.y = cy;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  // the machine under a client point: the nearest one within reach, at least a fingertip wide
  /** @param {number} cx @param {number} cy @returns {NodeId | null} */
  nodeAt(cx, cy) {
    const { graph } = this;
    if (!graph || !$('#graph')) return null;
    const p = this.mapPt(cx, cy), k = /** @type {SVGSVGElement} */ ($('#graph')).getScreenCTM().a;
    let best = null, bd = Infinity;
    for (const gn of graph.nodes) {
      const r = Math.max(this.ringR(gn) + 8, 26 / k), d = Math.hypot(gn.x - p.x, gn.y - p.y);
      if (d < r && d < bd) { bd = d; best = gn.id; }
    }
    return best;
  }
  // the machines along the links from a to b (shortest), cached per layout
  /** @param {NodeId} a @param {NodeId} b @returns {NodeId[] | null} */
  path(a, b) {
    const { paths } = this, key = a + '>' + b;
    if (paths[key] !== undefined) return paths[key];
    /** @type {Record<NodeId, NodeId[]>} */
    const adj = {};
    for (const e of this.graph.edges) { (adj[e.a] = adj[e.a] || []).push(e.b); (adj[e.b] = adj[e.b] || []).push(e.a); }
    /** @type {Record<NodeId, NodeId | null>} */
    const prev = { [a]: null };
    const q = [a];
    while (q.length && !(b in prev)) { const x = q.shift(); for (const y of adj[x] || []) if (!(y in prev)) { prev[y] = x; q.push(y); } }
    if (!(b in prev)) return (paths[key] = null);
    const ids = [];
    for (let x = b; x !== null; x = prev[x]) ids.unshift(x);
    return (paths[key] = ids);
  }
}
