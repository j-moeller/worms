/* Network graph for the game screen: turns a scenario (segments, nodes, links) into a
 * drawable graph (Graph.build). Routers are the hubs of their segments and form the backbone; every other
 * machine hangs off its segment's router. Positions come from a deterministic force layout
 * in a landscape space (default 1000 × 560; the UI passes the stage's aspect). No DOM access.
 * Also the machines' shapes (shapeOf, iconKey, ICON_KEYS). */
import { NODE_TYPES } from './data.js';

/** @typedef {import('./types').Scenario} Scenario */
/** @typedef {{ scale: number, ext: number, top: number, bottom: number, sil: string, line: string, detail: string }} Icon */
/** @typedef {Icon & { r: number }} Shape  an icon with r, its radius in graph units */
/** @typedef {{ dx: number, dy: number, anchor: 'middle' | 'start' | 'end' }} Label  a name tag, relative to its machine */
/**
 * A machine on the map: where the design map puts it (anchor), where the layout put it (x, y), its name tag (label,
 * placed by the layout). seg: its segment (null for a router between segments); segs: the segments it is in or links.
 * @typedef {{ id: string, kind: string, icon: string, seg: string | null, segs: string[], isRouter: boolean,
 *   anchor: { x: number, y: number }, x: number, y: number, label: Label }} GraphNode
 */
/** @typedef {{ a: string, b: string, type: 'lan' | 'backbone' }} GraphEdge */
/** @typedef {{ seg: string, name: string, x: number, y: number, w: number, h: number, lw: number }} SegmentBox  lw: the legend's width */
/** @typedef {{ x1: number, y1: number, x2: number, y2: number }} Box */
/**
 * @typedef {{ W: number, H: number, nodes: GraphNode[], edges: GraphEdge[], boxes: SegmentBox[],
 *   byId: Record<string, GraphNode>, hub: Record<string, string> }} GraphParts
 */

const W = 1000, H = 560; // space the force layout is tuned for
/** the space the force layout is tuned for: { W, H } */
export const GRAPH_SIZE = { W, H };

/* ---------- icons per kind ----------
 * Drawn in a 40 × 40 design box centred at 0,0, then scaled per kind (bigger = more compute).
 *   sil    silhouette: background and clip for the compute fill
 *   line   visible outline edges (hand-drawn so overlapping parts do not show through)
 *   detail fine inner lines
 *   top/bottom  range the compute fill rises through (design units)
 *   ext    farthest point from the centre (design units); r = ext × scale (graph units) */
/** @type {Record<string, Icon>} */
const ICONS = {
  // printer: body, paper going in on top, paper coming out of the centre slot towards us
  printer: {
    scale: 0.92, ext: 19.5, top: -16, bottom: 16,
    sil: 'M-9 -16H9V-6H-9Z M-13.5 -7H13.5Q17 -7 17 -3.5V4.5Q17 8 13.5 8H-13.5Q-17 8 -17 4.5V-3.5Q-17 -7 -13.5 -7Z M-8 1H8L11 16H-11Z',
    line: 'M-9 -7V-16H9V-7 M-9.4 8H-13.5Q-17 8 -17 4.5V-3.5Q-17 -7 -13.5 -7H13.5Q17 -7 17 -3.5V4.5Q17 8 13.5 8H9.4 M-8 1L-11 16H11L8 1 M-11.5 1H11.5',
    detail: 'M-5 -12.5H5 M-6 11H6 M-7 13.6H3 M12.5 -3h.01',
  },
  // router: flat body, two antennas, status lights
  router: {
    scale: 0.88, ext: 23, top: 0, bottom: 14,
    sil: 'M-14 0H14Q18 0 18 4V10Q18 14 14 14H-14Q-18 14 -18 10V4Q-18 0 -14 0Z',
    line: 'M-14 0H14Q18 0 18 4V10Q18 14 14 14H-14Q-18 14 -18 10V4Q-18 0 -14 0Z M-10 0L-13.5 -14 M10 0L13.5 -14',
    detail: 'M-12 7h.01 M-7.5 7h.01 M-3 7h.01 M5 7H12',
  },
  // laptop: screen lid (rectangle) over a keyboard base (trapezoid)
  laptop: {
    scale: 0.95, ext: 23, top: -14, bottom: 13,
    sil: 'M-11.5 -14H11.5Q14 -14 14 -11.5V2.5Q14 5 11.5 5H-11.5Q-14 5 -14 2.5V-11.5Q-14 -14 -11.5 -14Z M-15.5 7H15.5L18.6 11.8Q19.2 13 17.8 13H-17.8Q-19.2 13 -18.6 11.8Z',
    line: 'M-11.5 -14H11.5Q14 -14 14 -11.5V2.5Q14 5 11.5 5H-11.5Q-14 5 -14 2.5V-11.5Q-14 -14 -11.5 -14Z M-15.5 7H15.5L18.6 11.8Q19.2 13 17.8 13H-17.8Q-19.2 13 -18.6 11.8Z',
    detail: 'M-10.5 -10.5H10.5V1.5H-10.5Z M-4 10H4',
  },
};
// other devices (shown in the tutorial; no node kind uses them yet)
// phone: a slab with a speaker slot and a home bar
ICONS.phone = {
  scale: 0.9, ext: 17.3, top: -15, bottom: 15,
  sil: 'M-5.5 -15H5.5Q8.5 -15 8.5 -12V12Q8.5 15 5.5 15H-5.5Q-8.5 15 -8.5 12V-12Q-8.5 -15 -5.5 -15Z',
  line: 'M-5.5 -15H5.5Q8.5 -15 8.5 -12V12Q8.5 15 5.5 15H-5.5Q-8.5 15 -8.5 12V-12Q-8.5 -15 -5.5 -15Z',
  detail: 'M-2.5 -11.5H2.5 M-2 11.5H2',
};
// smart TV: a wide screen on a short stand
ICONS.tv = {
  scale: 0.92, ext: 22.2, top: -13, bottom: 15,
  sil: 'M-15 -13H15Q18 -13 18 -10V6Q18 9 15 9H-15Q-18 9 -18 6V-10Q-18 -13 -15 -13Z M-1.5 9H1.5V13.5H-1.5Z M-8 13H8V15.5H-8Z',
  line: 'M-15 -13H15Q18 -13 18 -10V6Q18 9 15 9H-15Q-18 9 -18 6V-10Q-18 -13 -15 -13Z M0 9V14.5 M-8 14.5H8',
  detail: 'M-14.5 -9.5H14.5V5.5H-14.5Z',
};
// camera: a round webcam with its lens, on a foot
ICONS.camera = {
  scale: 0.9, ext: 18.7, top: -16, bottom: 15,
  sil: 'M-11 -5A11 11 0 1 0 11 -5A11 11 0 1 0 -11 -5Z M-1.5 5H1.5V10.5H-1.5Z M-8.5 10H8.5Q10.5 10 10.5 12.5Q10.5 15 8.5 15H-8.5Q-10.5 15 -10.5 12.5Q-10.5 10 -8.5 10Z',
  line: 'M-11 -5A11 11 0 1 0 11 -5A11 11 0 1 0 -11 -5Z M0 6V10 M-8.5 10H8.5Q10.5 10 10.5 12.5Q10.5 15 8.5 15H-8.5Q-10.5 15 -10.5 12.5Q-10.5 10 -8.5 10Z',
  detail: 'M-4.5 -5A4.5 4.5 0 1 0 4.5 -5A4.5 4.5 0 1 0 -4.5 -5Z M6 -11.5h.01',
};

/* Database: a cylinder of stacked discs, one status light per disc. It was the server icon;
 * kept for later (no node kind uses it now). */
/** @param {number} rings @returns {Icon} */
function cylinder(rings) {
  const n = rings + 1, h = 8.4, H = (n * h) / 2, rx = 15, ry = 4.5;
  const f = (v) => +v.toFixed(2);
  const arc = (y, sweep) => `A${rx} ${ry} 0 0 ${sweep} ${rx} ${f(y)}`;
  const ringYs = Array.from({ length: rings }, (_, k) => -H + (k + 1) * h);
  const sag = ry * Math.sqrt(1 - (10 / rx) ** 2); // how far a ring curves down at x = 10
  return {
    scale: 1.05, ext: f(Math.max(Math.hypot(rx, H), H + ry)), top: f(-H - ry), bottom: f(H + ry),
    sil: `M${-rx} ${f(-H)}${arc(-H, 1)}V${f(H)}A${rx} ${ry} 0 0 1 ${-rx} ${f(H)}Z`,
    line: `M${-rx} ${f(-H)}${arc(-H, 1)}V${f(H)}A${rx} ${ry} 0 0 1 ${-rx} ${f(H)}Z M${-rx} ${f(-H)}${arc(-H, 0)}` +
      ringYs.map((y) => ` M${-rx} ${f(y)}${arc(y, 0)}`).join(''),
    // one status light per disc
    detail: Array.from({ length: n }, (_, k) => `M10 ${f(-H + (k + 0.5) * h + sag)}h.01`).join(' '),
  };
}
ICONS.database = cylinder(1);

/* Server: rounded boxes stacked on top of each other, a status light (circle) in each.
 * Every extra box doubles the compute: 2 boxes = 8 CU (mail, web, VPN …), 3 boxes = 16 CU
 * (backend), 4 boxes = 32 CU (GPU backend). More boxes make it taller, so capacity reads
 * even at small sizes. */
/** @param {number} units @returns {Icon} */
function rack(units) {
  const w = 16, h = 9, gap = 2.2, rr = 2.6, led = 1.9, H = units * h + (units - 1) * gap, y0 = -H / 2;
  const f = (v) => +v.toFixed(2);
  const top = (k) => y0 + k * (h + gap);
  const box = (k) => {
    const t = f(top(k)), b = f(top(k) + h);
    return `M${-w + rr} ${t}H${w - rr}Q${w} ${t} ${w} ${f(t + rr)}V${f(b - rr)}Q${w} ${b} ${w - rr} ${b}H${-w + rr}Q${-w} ${b} ${-w} ${f(b - rr)}V${f(t + rr)}Q${-w} ${t} ${-w + rr} ${t}Z`;
  };
  const boxes = Array.from({ length: units }, (_, k) => box(k)).join(' ');
  return {
    scale: 0.95, ext: f(Math.hypot(w, H / 2)), top: f(-H / 2), bottom: f(H / 2),
    sil: boxes,
    line: boxes,
    // the status light: a small circle near the right end of each box
    detail: Array.from({ length: units }, (_, k) => { const cy = f(top(k) + h / 2), x = f(w - 5 - led); return `M${x} ${cy}a${led} ${led} 0 1 0 ${f(2 * led)} 0a${led} ${led} 0 1 0 ${f(-2 * led)} 0`; }).join(' '),
  };
}
ICONS.server1 = rack(2);
ICONS.server2 = rack(3);
ICONS.server3 = rack(4);
ICONS.server = ICONS.server1;

/* Icon of a node type: its kind, servers by capacity (stacked boxes). */
/** @param {string} typeId a key of NODE_TYPES @returns {string} */
export function iconKey(typeId) {
  const t = NODE_TYPES[typeId];
  if (t.kind !== 'server') return t.kind;
  return 'server' + (t.cu >= 32 ? 3 : t.cu >= 16 ? 2 : 1);
}
/* A machine's shape by its icon key (laptop for an unknown key), with r, its radius in graph units. */
/** @param {string} key @returns {Shape} */
export function shapeOf(key) {
  const ic = ICONS[key] || ICONS.laptop;
  return Object.assign({}, ic, { r: ic.ext * ic.scale });
}
/** every icon key, in the order the icons are defined */
export const ICON_KEYS = Object.keys(ICONS);

/* ---------- graph ---------- */
export class Graph {
  /**
   * A scenario's graph, laid out; Graph.build makes one.
   * @param {GraphParts} g
   */
  constructor(g) {
    this.W = g.W; // the drawing area (graph units)
    this.H = g.H;
    this.nodes = g.nodes; // the machines, in the scenario's order
    this.edges = g.edges; // a machine to its segment's hub (lan); routers that share a segment (backbone)
    this.boxes = g.boxes; // the segment boxes
    this.byId = g.byId; // the machines by id
    this.hub = g.hub; // the hub of each segment (a machine id), by segment id
  }

  /**
   * Lays a scenario out in a space of size (GRAPH_SIZE when not given).
   * @param {Scenario} scn @param {{ W: number, H: number }} [size] @returns {Graph}
   */
  static build(scn, size) {
    const OW = (size && size.W) || W, OH = (size && size.H) || H;
    const links = scn.links;
    const mapH = Math.max(...scn.segments.map((s) => s.y + s.h));
    const segById = Object.fromEntries(scn.segments.map((s) => [s.id, s]));
    // landscape: the portrait design maps are transposed (top-to-bottom becomes left-to-right)
    const tx = (x, y) => ({ x: (y / mapH) * W, y: (x / 360) * H });
    const segAnchor = (id) => { const s = segById[id]; return tx(s.x + s.w / 2, s.y + s.h / 2); };

    const nodes = /** @type {GraphNode[]} */ (scn.nodes.map((d) => {
      const kind = NODE_TYPES[d.type].kind;
      const segs = d.seg ? [d.seg] : [...new Set(links.filter((l) => l.via === d.id).flatMap((l) => [l.a, l.b]))];
      const anchor = d.seg ? segAnchor(d.seg) : tx(d.x, d.y);
      return { id: d.id, kind, icon: iconKey(d.type), seg: d.seg, segs, isRouter: kind === 'router', anchor, x: 0, y: 0 };
    }));
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

    // hub of each segment: a router inside it, else the router with most links into it, else its biggest machine
    /** @type {Record<string, string>} */
    const hub = {};
    for (const s of scn.segments) {
      const members = nodes.filter((n) => n.seg === s.id && !n.isRouter);
      if (!members.length) continue;
      const routers = nodes.filter((n) => n.isRouter && n.segs.includes(s.id));
      const inside = routers.find((r) => r.seg === s.id);
      if (inside) { hub[s.id] = inside.id; continue; }
      if (routers.length) {
        const count = (r) => links.filter((l) => l.via === r.id && (l.a === s.id || l.b === s.id)).length;
        const a = segAnchor(s.id), dist = (r) => Math.hypot(r.anchor.x - a.x, r.anchor.y - a.y);
        hub[s.id] = routers.slice().sort((p, q) => count(q) - count(p) || dist(p) - dist(q))[0].id;
        continue;
      }
      const rank = { server: 3, laptop: 2, router: 1, printer: 0 };
      hub[s.id] = members.slice().sort((a, b) => rank[b.kind] - rank[a.kind])[0].id;
    }

    /** @type {GraphEdge[]} */
    const edges = [];
    const seen = new Set();
    /** @param {string} a @param {string} b @param {GraphEdge['type']} type */
    const addEdge = (a, b, type) => {
      if (a === b) return;
      const k = a < b ? a + '|' + b : b + '|' + a;
      if (seen.has(k)) return;
      seen.add(k);
      edges.push({ a, b, type });
    };
    for (const n of nodes) if (!n.isRouter && hub[n.seg]) addEdge(n.id, hub[n.seg], 'lan');
    const routers = nodes.filter((n) => n.isRouter);
    for (let i = 0; i < routers.length; i++) for (let j = i + 1; j < routers.length; j++) {
      if (routers[i].segs.some((s) => routers[j].segs.includes(s))) addEdge(routers[i].id, routers[j].id, 'backbone');
    }

    layout(nodes, edges, byId, OW, OH);
    separate(nodes, OW, OH);
    placeLabels(nodes, OW, OH);

    const boxes = segmentBoxes(scn, nodes, OW, OH);
    return new Graph({ W: OW, H: OH, nodes, edges, boxes, byId, hub });
  }
}

/** @param {GraphNode[]} nodes @param {GraphEdge[]} edges @param {Record<string, GraphNode>} byId @param {number} OW @param {number} OH */
function layout(nodes, edges, byId, OW, OH) {
  // deterministic start: around the anchor of the node's segment
  const idx = {};
  for (const n of nodes) {
    const k = n.seg || n.id;
    const i = (idx[k] = (idx[k] ?? -1) + 1);
    const a = i * 2.39996, r = n.isRouter ? 0 : 30 + 14 * Math.sqrt(i);
    n.x = n.anchor.x + r * Math.cos(a);
    n.y = n.anchor.y + r * Math.sin(a);
  }
  const k = 78; // ideal edge length
  const iters = 700;
  // segments are drawn as boxes: keep each segment a compact cluster, keep clusters apart,
  // and keep routers between segments off the clusters (they sit between the boxes)
  const SEP = 150, RSEP = 95;
  for (let it = 0; it < iters; it++) {
    const temp = 40 * (1 - it / iters) + 0.5;
    const disp = nodes.map(() => ({ x: 0, y: 0 }));
    const cen = {};
    for (const n of nodes) if (n.seg) { const c = (cen[n.seg] = cen[n.seg] || { x: 0, y: 0, k: 0 }); c.x += n.x; c.y += n.y; c.k++; }
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      let dx = a.x - b.x, dy = a.y - b.y;
      let d = Math.hypot(dx, dy);
      if (d < 0.01) { dx = 0.01 * (i - j); dy = 0.01; d = Math.hypot(dx, dy); }
      let f = (k * k) / d + (d < 78 ? (78 - d) * 5 : 0);
      if (a.seg && b.seg && a.seg !== b.seg && d < SEP) f += (SEP - d) * 4;
      else if (!a.seg !== !b.seg && d < RSEP) f += (RSEP - d) * 3;
      disp[i].x += (dx / d) * f; disp[i].y += (dy / d) * f;
      disp[j].x -= (dx / d) * f; disp[j].y -= (dy / d) * f;
    }
    for (const e of edges) {
      const a = byId[e.a], b = byId[e.b];
      const ia = nodes.indexOf(a), ib = nodes.indexOf(b);
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.max(0.01, Math.hypot(dx, dy));
      const f = ((d * d) / k) * (e.type === 'backbone' ? 0.6 : 1);
      disp[ia].x -= (dx / d) * f; disp[ia].y -= (dy / d) * f;
      disp[ib].x += (dx / d) * f; disp[ib].y += (dy / d) * f;
    }
    nodes.forEach((n, i) => {
      const g = n.isRouter ? 2.2 : 0.9; // keep segments where the design map put them
      disp[i].x += (n.anchor.x - n.x) * g;
      disp[i].y += (n.anchor.y - n.y) * g;
      if (n.seg) { const c = cen[n.seg]; disp[i].x += (c.x / c.k - n.x) * 0.8; disp[i].y += (c.y / c.k - n.y) * 0.8; }
      const d = Math.hypot(disp[i].x, disp[i].y) || 1;
      n.x += (disp[i].x / d) * Math.min(d, temp);
      n.y += (disp[i].y / d) * Math.min(d, temp);
    });
  }
  // fit into the drawing area
  const pad = { l: 60, r: 60, t: 66, b: 62 };
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
  // axes scale independently (positions only; shapes keep their size) to use the landscape space
  const sx = Math.min((OW - pad.l - pad.r) / bw, 2.4), sy = Math.min((OH - pad.t - pad.b) / bh, 2.4);
  const ox = pad.l + (OW - pad.l - pad.r - bw * sx) / 2, oy = pad.t + (OH - pad.t - pad.b - bh * sy) / 2;
  for (const n of nodes) { n.x = ox + (n.x - minX) * sx; n.y = oy + (n.y - minY) * sy; }
}

/* Final touch for the segment boxes (final coordinates): boxes must not overlap, and a router
 * between segments must not sit inside a box it does not belong to. Moves whole segments
 * apart and routers out of foreign boxes, a little at a time. */
/** @param {GraphNode[]} nodes @param {number} OW @param {number} OH */
function separate(nodes, OW, OH) {
  const GAP = 16, M = { l: 44, r: 44, t: 50, b: 62 }; // room for rings, name tags and box padding
  const segs = [...new Set(nodes.filter((n) => n.seg).map((n) => n.seg))];
  const members = Object.fromEntries(segs.map((id) => [id, nodes.filter((n) => n.seg === id)]));
  const free = nodes.filter((n) => !n.seg);
  const box = (id) => extent(members[id], 10); // name tags as placed right now
  const shift = (list, dx, dy) => { for (const n of list) { n.x += dx; n.y += dy; } };
  const clamp = () => { for (const n of nodes) { n.x = Math.max(M.l, Math.min(OW - M.r, n.x)); n.y = Math.max(M.t, Math.min(OH - M.b, n.y)); } };
  for (let it = 0; it < 80; it++) {
    let moved = false;
    placeLabels(nodes, OW, OH);
    const B = Object.fromEntries(segs.map((id) => [id, box(id)]));
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
      const a = B[segs[i]], b = B[segs[j]];
      const ox = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) + GAP, oy = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) + GAP;
      if (ox <= 0 || oy <= 0) continue;
      moved = true;
      if (ox < oy) { const d = Math.sign(a.x1 + a.x2 - b.x1 - b.x2) || 1; shift(members[segs[i]], (d * ox) / 4, 0); shift(members[segs[j]], (-d * ox) / 4, 0); }
      else { const d = Math.sign(a.y1 + a.y2 - b.y1 - b.y2) || 1; shift(members[segs[i]], 0, (d * oy) / 4); shift(members[segs[j]], 0, (-d * oy) / 4); }
    }
    for (const r of free) {
      const e = extent([r], 4); // the router with its ring and name tag
      for (const id of segs) {
        const b = B[id];
        const pen = [e.x2 - b.x1, b.x2 - e.x1, e.y2 - b.y1, b.y2 - e.y1]; // to leave left, right, up, down
        if (Math.min(...pen) <= 0) continue;
        moved = true;
        const k = pen.indexOf(Math.min(...pen)), step = Math.min(...pen) / 2 + 1;
        // the router steps out, the segment steps back
        const dx = k === 0 ? -step : k === 1 ? step : 0, dy = k === 2 ? -step : k === 3 ? step : 0;
        r.x += dx; r.y += dy; shift(members[id], -dx / 2, -dy / 2);
      }
    }
    clamp();
    if (!moved) break;
  }
}

/* Name tags: below the machine if there is room, else above, right or left (first spot that is clear).
 * Offsets are relative to the machine; the arc ring sits at r + 7. */
/** @param {Box} a @param {Box} b */
const hitsBox = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
/** @param {Box} box @param {GraphNode[]} nodes @param {Box[]} placed @param {GraphNode} self */
function clashes(box, nodes, placed, self) {
  return nodes.some((o) => {
    if (o === self) return false;
    const r = shapeOf(o.icon).r + 9; // body plus suspicion ring
    const cx = Math.max(box.x1, Math.min(o.x, box.x2)), cy = Math.max(box.y1, Math.min(o.y, box.y2));
    return Math.hypot(o.x - cx, o.y - cy) < r;
  }) || placed.some((b) => hitsBox(box, b));
}
/** @param {GraphNode[]} nodes @param {number} OW @param {number} OH @returns {Box[]} */
function placeLabels(nodes, OW, OH) {
  /** @type {Box[]} */
  const placed = [];
  for (const n of nodes) {
    const sh = shapeOf(n.icon), R = sh.r + 7, w = n.id.length * 8 + 4, h = 15;
    /** @type {Label[]} */
    const cands = [
      { dx: 0, dy: R + 17, anchor: 'middle' },
      { dx: 0, dy: -R - 7, anchor: 'middle' },
      { dx: R + 5, dy: 5, anchor: 'start' },
      { dx: -R - 5, dy: 5, anchor: 'end' },
    ];
    let pick = cands[0];
    for (const c of cands) {
      const x1 = n.x + c.dx - (c.anchor === 'middle' ? w / 2 : c.anchor === 'end' ? w : 0);
      const box = { x1, x2: x1 + w, y1: n.y + c.dy - h + 3, y2: n.y + c.dy + 3 };
      if (box.x1 < 4 || box.x2 > OW - 4 || box.y1 < 24 || box.y2 > OH - 6) continue; // room for the segment box
      if (!clashes(box, nodes, placed, n)) { pick = c; placed.push(box); break; }
    }
    n.label = pick;
  }
  return placed;
}

/* Segment boxes: a dashed rounded rectangle around the machines of each segment, their
 * suspicion rings and name tags. Routers between segments stay outside. The name sits on
 * the top border, like a legend. */
/** @param {Scenario} scn @param {GraphNode[]} nodes @param {number} OW @param {number} OH @returns {SegmentBox[]} */
function segmentBoxes(scn, nodes, OW, OH) {
  /** @type {SegmentBox[]} */
  const out = [];
  for (const s of scn.segments) {
    const members = nodes.filter((n) => n.seg === s.id);
    if (!members.length) continue;
    const e = extent(members, 10);
    const x1 = Math.max(3, e.x1), y1 = Math.max(10, e.y1);
    let x2 = Math.min(OW - 3, e.x2);
    const y2 = Math.min(OH - 3, e.y2);
    const lw = s.name.length * 7.2 + 12; // legend width (11 px mono, caps)
    if (x2 - x1 < lw + 24) x2 = Math.min(OW - 3, x1 + lw + 24);
    out.push({ seg: s.id, name: s.name, x: x1, y: y1, w: x2 - x1, h: y2 - y1, lw });
  }
  return out;
}
/* Bounding box of machines with their suspicion rings and name tags, plus padding
 * (a little more on top, for the segment's name). */
/** @param {GraphNode[]} list @param {number} pad @returns {Box} */
function extent(list, pad) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const n of list) {
    const r = shapeOf(n.icon).r + 9, lb = labelBox(n);
    x1 = Math.min(x1, n.x - r, lb.x1); x2 = Math.max(x2, n.x + r, lb.x2);
    y1 = Math.min(y1, n.y - r, lb.y1); y2 = Math.max(y2, n.y + r, lb.y2);
  }
  return { x1: x1 - pad, y1: y1 - pad - 4, x2: x2 + pad, y2: y2 + pad };
}
/** @param {GraphNode} n @returns {Box} */
function labelBox(n) {
  const c = n.label, w = n.id.length * 8 + 4, h = 15;
  const x1 = n.x + c.dx - (c.anchor === 'middle' ? w / 2 : c.anchor === 'end' ? w : 0);
  return { x1, x2: x1 + w, y1: n.y + c.dy - h + 3, y2: n.y + c.dy + 3 };
}
