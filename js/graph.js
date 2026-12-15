/* Network graph for the game screen: turns a scenario (segments, nodes, links) into a
 * drawable graph. Routers are the hubs of their segments and form the backbone; every other
 * machine hangs off its segment's router. Positions come from a deterministic force layout
 * in a landscape space (default 1000 × 560; the UI passes the stage's aspect). No DOM access. */
(function (root) {
  'use strict';
  const WG = root.WG;
  const W = 1000, H = 560; // space the force layout is tuned for

  /* ---------- icons per kind ----------
   * Drawn in a 40 × 40 design box centred at 0,0, then scaled per kind (bigger = more compute).
   *   sil    silhouette: background and clip for the compute fill
   *   line   visible outline edges (hand-drawn so overlapping parts do not show through)
   *   detail fine inner lines
   *   top/bottom  range the compute fill rises through (design units)
   *   ext    farthest point from the centre (design units); r = ext × scale (graph units) */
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
  /* Server: a database cylinder of stacked discs. Every ring doubles the compute:
   * 1 ring = 8 CU (mail, web, VPN …), 2 rings = 16 CU (backend), 3 rings = 32 CU (GPU backend).
   * More rings make the cylinder taller, so capacity reads even at small sizes. */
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
  ICONS.server1 = cylinder(1);
  ICONS.server2 = cylinder(2);
  ICONS.server3 = cylinder(3);
  ICONS.server = ICONS.server1;

  /* Icon of a node type: its kind, servers by capacity (rings). */
  function iconKey(typeId) {
    const t = WG.NODE_TYPES[typeId];
    if (t.kind !== 'server') return t.kind;
    return 'server' + (t.cu >= 32 ? 3 : t.cu >= 16 ? 2 : 1);
  }
  function shape(key) {
    const ic = ICONS[key] || ICONS.laptop;
    return Object.assign({}, ic, { r: ic.ext * ic.scale });
  }
  WG.iconKey = iconKey;
  WG.ICON_KEYS = Object.keys(ICONS);
  WG.shapeOf = shape;

  /* ---------- graph ---------- */
  function buildGraph(scn, size) {
    const OW = (size && size.W) || W, OH = (size && size.H) || H;
    const links = scn.links;
    const mapH = Math.max(...scn.segments.map((s) => s.y + s.h));
    const segById = Object.fromEntries(scn.segments.map((s) => [s.id, s]));
    // landscape: the portrait design maps are transposed (top-to-bottom becomes left-to-right)
    const tx = (x, y) => ({ x: (y / mapH) * W, y: (x / 360) * H });
    const segAnchor = (id) => { const s = segById[id]; return tx(s.x + s.w / 2, s.y + s.h / 2); };

    const nodes = scn.nodes.map((d) => {
      const kind = WG.NODE_TYPES[d.type].kind;
      const segs = d.seg ? [d.seg] : [...new Set(links.filter((l) => l.via === d.id).flatMap((l) => [l.a, l.b]))];
      const anchor = d.seg ? segAnchor(d.seg) : tx(d.x, d.y);
      return { id: d.id, kind, icon: iconKey(d.type), seg: d.seg, segs, isRouter: kind === 'router', anchor, x: 0, y: 0 };
    });
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

    // hub of each segment: a router inside it, else the router with most links into it, else its biggest machine
    const hub = {};
    for (const s of scn.segments) {
      const members = nodes.filter((n) => n.seg === s.id && !n.isRouter);
      if (!members.length) continue;
      const routers = nodes.filter((n) => n.isRouter && n.segs.includes(s.id));
      const inside = routers.find((r) => r.seg === s.id);
      if (inside) { hub[s.id] = inside.id; continue; }
      if (routers.length) {
        const count = (r) => links.filter((l) => l.via === r.id && (l.a === s.id || l.b === s.id)).length;
        hub[s.id] = routers.slice().sort((a, b) => count(b) - count(a))[0].id;
        continue;
      }
      const rank = { server: 3, laptop: 2, router: 1, printer: 0 };
      hub[s.id] = members.slice().sort((a, b) => rank[b.kind] - rank[a.kind])[0].id;
    }

    const edges = [];
    const seen = new Set();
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
    const taken = placeLabels(nodes, OW, OH);

    // faint segment labels above each cluster
    const labels = [];
    for (const s of scn.segments) {
      const members = nodes.filter((n) => n.seg === s.id && !n.isRouter);
      if (!members.length) continue;
      const cx = members.reduce((a, n) => a + n.x, 0) / members.length;
      const top = Math.min(...members.map((n) => n.y)), bottom = Math.max(...members.map((n) => n.y));
      const left = Math.min(...members.map((n) => n.x)), right = Math.max(...members.map((n) => n.x));
      const w = s.name.length * 10 + 8, h = 16;
      // above the cluster, below it, then beside it: first spot clear of machines and name tags
      const cands = [[cx, top - 46], [cx, bottom + 62], [cx, top - 70], [left - 40 - w / 2, (top + bottom) / 2], [right + 40 + w / 2, (top + bottom) / 2], [cx, bottom + 86]];
      let pick = null;
      for (const [x, y] of cands) {
        const box = { x1: x - w / 2, x2: x + w / 2, y1: y - h + 3, y2: y + 3 };
        if (box.x1 < 4 || box.x2 > OW - 4 || box.y1 < 4 || box.y2 > OH - 2) continue;
        if (clashes(box, nodes, taken)) continue;
        pick = { x, y }; taken.push(box); break;
      }
      if (pick) labels.push({ seg: s.id, name: s.name, x: pick.x, y: pick.y });
    }
    return { W: OW, H: OH, nodes, edges, labels, byId, hub };
  }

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
    for (let it = 0; it < iters; it++) {
      const temp = 40 * (1 - it / iters) + 0.5;
      const disp = nodes.map(() => ({ x: 0, y: 0 }));
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        let dx = a.x - b.x, dy = a.y - b.y;
        let d = Math.hypot(dx, dy);
        if (d < 0.01) { dx = 0.01 * (i - j); dy = 0.01; d = Math.hypot(dx, dy); }
        const f = (k * k) / d + (d < 78 ? (78 - d) * 5 : 0);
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
        const d = Math.hypot(disp[i].x, disp[i].y) || 1;
        n.x += (disp[i].x / d) * Math.min(d, temp);
        n.y += (disp[i].y / d) * Math.min(d, temp);
      });
    }
    // fit into the drawing area
    const pad = { l: 64, r: 64, t: 56, b: 50 };
    const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
    // axes scale independently (positions only; shapes keep their size) to use the landscape space
    const sx = Math.min((OW - pad.l - pad.r) / bw, 2.4), sy = Math.min((OH - pad.t - pad.b) / bh, 2.4);
    const ox = pad.l + (OW - pad.l - pad.r - bw * sx) / 2, oy = pad.t + (OH - pad.t - pad.b - bh * sy) / 2;
    for (const n of nodes) { n.x = ox + (n.x - minX) * sx; n.y = oy + (n.y - minY) * sy; }
  }

  /* Name tags: below the machine if there is room, else above, right or left (first spot that is clear).
   * Offsets are relative to the machine; the arc ring sits at r + 7. */
  const hitsBox = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
  function clashes(box, nodes, placed, self) {
    return nodes.some((o) => {
      if (o === self) return false;
      const r = shape(o.icon).r + 9; // body plus suspicion ring
      const cx = Math.max(box.x1, Math.min(o.x, box.x2)), cy = Math.max(box.y1, Math.min(o.y, box.y2));
      return Math.hypot(o.x - cx, o.y - cy) < r;
    }) || placed.some((b) => hitsBox(box, b));
  }
  function placeLabels(nodes, OW, OH) {
    const placed = [];
    for (const n of nodes) {
      const sh = shape(n.icon), R = sh.r + 7, w = n.id.length * 8 + 4, h = 15;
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
        if (box.x1 < 0 || box.x2 > OW || box.y1 < 0 || box.y2 > OH) continue;
        if (!clashes(box, nodes, placed, n)) { pick = c; placed.push(box); break; }
      }
      n.label = pick;
    }
    return placed;
  }

  WG.buildGraph = buildGraph;
  WG.GRAPH_SIZE = { W, H };
  if (typeof module !== 'undefined') module.exports = WG;
})(typeof window !== 'undefined' ? window : globalThis);
