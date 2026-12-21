/* The map: the network as SVG (layout and markup), the current layout (graph) and its geometry: where a machine
 * is on the screen, which machine is under a point, the path along the links between two machines.
 * mount() lays the map out for the stage's shape; a new layout says 'map:mounted', a size that keeps the layout
 * says 'map:resized'. Nothing here changes the state. */
(function () {
  'use strict';
  const WG = window.WG;
  const { $, esc } = WG.kit;

  const ARC_GAP = 7;
  /* the compute ring: three segments from the top, clockwise; Low lights one, Medium two, High all three */
  function ringSegs(R) {
    const C = 2 * Math.PI * R, gap = 8, L = C / 3 - gap, off = (gap / 2 / C) * 360;
    return [0, 1, 2].map((i) => `<circle class="cseg s${i}" r="${R.toFixed(1)}" transform="rotate(${(-90 + i * 120 + off).toFixed(1)})" stroke-dasharray="${L.toFixed(1)} ${C.toFixed(1)}"/>`).join('');
  }
  const LIT = { low: 1, medium: 2, high: 3 };

  /* graph space for a stage of w × h pixels: bigger networks get more room */
  function layoutFor(scn, w, h) {
    const aspect = w && h ? w / h : 1.8;
    const count = scn.nodes.length;
    const minH = count > 20 ? 500 : count > 12 ? 420 : 380;
    const H = Math.round(Math.min(560, Math.max(minH, h || 0)));
    const W = Math.round(H * Math.min(3.2, Math.max(1.3, aspect)));
    return WG.buildGraph(scn, { W, H });
  }

  function graphSvg(sim, graph) {
    const clips = WG.ICON_KEYS.map((k) => `<clipPath id="clip-${k}"><path d="${WG.shapeOf(k).sil}"/></clipPath>`).join('');
    const edges = graph.edges.map((e, i) => {
      const a = graph.byId[e.a], b = graph.byId[e.b];
      return `<line class="edge ${e.type}" data-edge="${i}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`;
    }).join('');
    // network segments: dashed rounded boxes, the name on the top border
    const segs = graph.boxes.map((b) => `<g class="seg" data-seg="${b.seg}"><rect class="seg-box" x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" rx="16"/>
      <rect class="seg-tab" x="${(b.x + 12).toFixed(1)}" y="${(b.y - 7).toFixed(1)}" width="${b.lw.toFixed(1)}" height="14" rx="4"/>
      <text class="seg-label" x="${(b.x + 18).toFixed(1)}" y="${(b.y + 4).toFixed(1)}">${esc(b.name)}</text></g>`).join('');
    const nodes = graph.nodes.map((gn) => {
      const sh = WG.shapeOf(gn.icon);
      const R = sh.r + ARC_GAP;
      const C = 2 * Math.PI * R;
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

  WG.game.define('map', ['state', 'bus'], ({ state, bus }) => {
    let graph = null, aspect = 0, paths = {};

    // the map laid out for the stage's shape; again when the shape changes enough
    function mount() {
      const wrap = $('#graph-wrap');
      if (!wrap) return;
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (graph && (!w || !h || w < h)) return; // portrait: the rotate overlay is up; keep the old layout
      const a = w && h ? w / h : 1.8;
      if (graph && Math.abs(a - aspect) / aspect < 0.08) { bus.emit('map:resized'); return; }
      graph = layoutFor(state.sim.scn, w, h);
      aspect = a;
      paths = {};
      wrap.innerHTML = graphSvg(state.sim, graph);
      bus.emit('map:mounted');
    }

    /* ---------- geometry ---------- */
    const nodeEl = (id) => document.querySelector(`#graph [data-node="${id}"]`);
    const layer = (id) => document.querySelector('#graph #' + id); // fx, gest, orders, comm, bubbles, pops
    const ringR = (gn) => WG.shapeOf(gn.icon).r + ARC_GAP; // a machine's compute ring
    // a point of the map in the stage's pixels (k: pixels per map unit), and a client point on the map
    function stagePt(x, y) {
      const m = $('#graph').getScreenCTM(), s = $('.stage').getBoundingClientRect();
      return { x: m.a * x + m.e - s.left, y: m.d * y + m.f - s.top, k: m.a };
    }
    function mapPt(cx, cy) {
      const svg = $('#graph'), p = svg.createSVGPoint();
      p.x = cx; p.y = cy;
      return p.matrixTransform(svg.getScreenCTM().inverse());
    }
    // the machine under a client point: the nearest one within reach, at least a fingertip wide
    function nodeAt(cx, cy) {
      if (!graph || !$('#graph')) return null;
      const p = mapPt(cx, cy), k = $('#graph').getScreenCTM().a;
      let best = null, bd = Infinity;
      for (const gn of graph.nodes) {
        const r = Math.max(ringR(gn) + 8, 26 / k), d = Math.hypot(gn.x - p.x, gn.y - p.y);
        if (d < r && d < bd) { bd = d; best = gn.id; }
      }
      return best;
    }
    // the machines along the links from a to b (shortest), cached per layout
    function path(a, b) {
      const key = a + '>' + b;
      if (paths[key] !== undefined) return paths[key];
      const adj = {};
      for (const e of graph.edges) { (adj[e.a] = adj[e.a] || []).push(e.b); (adj[e.b] = adj[e.b] || []).push(e.a); }
      const prev = { [a]: null }, q = [a];
      while (q.length && !(b in prev)) { const x = q.shift(); for (const y of adj[x] || []) if (!(y in prev)) { prev[y] = x; q.push(y); } }
      if (!(b in prev)) return (paths[key] = null);
      const ids = [];
      for (let x = b; x !== null; x = prev[x]) ids.unshift(x);
      return (paths[key] = ids);
    }

    return {
      get graph() { return graph; },
      byId: (id) => (graph ? graph.byId[id] || null : null),
      mount, nodeEl, layer, ringR, stagePt, mapPt, nodeAt, path, LIT, ARC_GAP,
    };
  });
})();
