/* Network graph for the game screen: turns a scenario (segments, nodes, links) into a
 * drawable graph. Routers are the hubs of their segments and form the backbone; every other
 * machine hangs off its segment's router. Positions come from a deterministic force layout
 * in a landscape space (default 1000 × 560; the UI passes the stage's aspect). No DOM access. */
(function (root) {
  'use strict';
  const WG = root.WG;
  const W = 1000, H = 560; // space the force layout is tuned for

  /* ---------- shapes per kind (centered at 0,0) ---------- */
  const SIZE = { printer: 15, router: 16, laptop: 17, server: 19 };
  function poly(points) { return 'M' + points.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z'; }
  function shape(kind) {
    const s = SIZE[kind] || 17;
    switch (WG.KINDS[kind].shape) {
      case 'triangle': return { d: poly([[0, -1.2 * s], [1.15 * s, 0.8 * s], [-1.15 * s, 0.8 * s]]), top: -1.2 * s, bottom: 0.8 * s, r: 1.2 * s };
      case 'diamond': return { d: poly([[0, -1.2 * s], [1.2 * s, 0], [0, 1.2 * s], [-1.2 * s, 0]]), top: -1.2 * s, bottom: 1.2 * s, r: 1.2 * s };
      case 'hexagon': {
        const r = 1.12 * s;
        const pts = Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i - Math.PI / 2; return [r * Math.cos(a), r * Math.sin(a)]; });
        return { d: poly(pts), top: -r, bottom: r, r };
      }
      default: return { d: `M${-s} 0a${s} ${s} 0 1 0 ${2 * s} 0a${s} ${s} 0 1 0 ${-2 * s} 0Z`, top: -s, bottom: s, r: s };
    }
  }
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
      return { id: d.id, kind, seg: d.seg, segs, isRouter: kind === 'router', anchor, x: 0, y: 0 };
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
        const f = (k * k) / d + (d < 70 ? (70 - d) * 5 : 0);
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
      const r = shape(o.kind).r + 9; // body plus suspicion ring
      const cx = Math.max(box.x1, Math.min(o.x, box.x2)), cy = Math.max(box.y1, Math.min(o.y, box.y2));
      return Math.hypot(o.x - cx, o.y - cy) < r;
    }) || placed.some((b) => hitsBox(box, b));
  }
  function placeLabels(nodes, OW, OH) {
    const placed = [];
    for (const n of nodes) {
      const sh = shape(n.kind), R = sh.r + 7, w = n.id.length * 8 + 4, h = 15;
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
