/* Render: the state, drawn. Every frame the HUD, the map's machines and links, the orders, the bubbles, the
 * strip or the defenders' panel and the inside of a machine are brought in line with the state (the engine,
 * the view, the orders, the gesture). Drawing changes nothing in the game. Everything is worked out again each
 * frame, with no flags saying what changed (the rules change too often for those to stay right); the DOM is
 * only written where it shows something else (setText, setAttr, setStyle; keys for the larger pieces). It hears when a finger is on the strip or the panel (panel:touch) and when the map is
 * laid out again (map:mounted).
 * Movement is anim.js, one-shot effects fx.js. */
import { $, esc, fmt, fmt1, reduceMotion, now, SVGNS, I, boltIco, shapeIcon, heatColor, setText, setAttr, setStyle } from '../kit.js';
import { STAGE_NAMES, CVE_STAGES } from '../data.js';
import { shapeOf } from '../graph.js';

/** @typedef {import('../types').NodeId} NodeId */
/** @typedef {import('../sim.js').Sim} Sim */
/** a machine, as the engine has it @typedef {Sim['nodes'][string]} Machine */
/** @typedef {import('../graph.js').GraphNode} GraphNode */
/** A prompt bubble on the map: where it is, its tail, when it popped up, whether it has faded away
 * @typedef {{ bx: number, by: number, tail: string, born: number, faded?: boolean }} Bubble */
/** A hole the worm knows on a machine: the vulnerability, and whether it is patched there
 * @typedef {[vid: string, patched: boolean]} Hole */

export class Renderer {
  static key = /** @type {const} */ ('render');
  static needs = /** @type {const} */ (['state', 'bus', 'map', 'traffic']);
  /** the vulnerabilities' colours, in the order the worm learns them (a style can swap them: --hole0 …) */
  static CVE_COLORS = ['#FF9F45', '#36D6B5', '#8C9BFF', '#F2EEE6', '#FF8FB8', '#C8A27A', '#B7E46B'];
  /** a prompt bubble shows this long (ms), then fades away over BUBBLE_FADE */
  static BUBBLE_SHOW = 2000;
  static BUBBLE_FADE = 2600;

  /** @param {Pick<import('../types').Parts, 'state' | 'bus' | 'map' | 'traffic'>} deps */
  constructor({ state, bus, map, traffic }) {
    this.state = state;
    this.map = map;
    this.traffic = traffic;
    /** each vulnerability's colour, as an index into CVE_COLORS @type {Record<string, number>} */
    this.cveIdx = {};
    this.cveKey = ''; // what the legend shows
    /** the alert stage the chip shows @type {number | undefined} */
    this.stage = undefined;
    this.goalShown = false;
    /** the prompt bubbles, by copy @type {Record<NodeId, Bubble>} */
    this.bubbles = {};
    this.panelKey = ''; // the markup the strip or the panel shows
    this.panelAt = 0; // when it was last built
    this.panelSig = ''; // what it is for: 'node:id:setting', 'defense::' …
    this.panelTouch = false; // a finger is on it
    /** the machine whose inside is shown @type {NodeId | null} */
    this.inside = null;
    for (const v of state.sim.malware.exploits) this.cveColor(v);
    bus.on('panel:touch', ({ down }) => { this.panelTouch = down; });
    bus.on('map:mounted', () => { this.bubbles = {}; });
  }

  draw() {
    const { state, map } = this, q = state.q;
    if (!map.graph) return;
    const sim = state.sim, d = sim.def, gm = $('#game');
    // top left: compute connected and goal progress
    setText($('#rate'), fmt1(sim.compute.rate));
    const gp = Math.min(100, (100 * sim.compute.earned) / sim.goal);
    setStyle($('#goal-fill'), 'width', gp.toFixed(1) + '%');
    setText($('#goal-txt'), sim.goalReached ? `goal reached · ${fmt(sim.compute.earned)} CU` : `${fmt(sim.compute.earned)} / ${fmt(sim.goal)} CU goal`);
    $('#goal').classList.toggle('done', sim.goalReached);
    if (sim.goalReached && !this.goalShown) { this.goalShown = true; $('.compute').classList.add('flash'); }
    // top right: copies running now, and a countdown per strand the defenders analyse
    setText($('#day'), `Day ${Math.floor(sim.day) + 1}`);
    const act = sim.activeNodes();
    setText($('#wcount'), act.filter((n) => q.active(n)).length);
    this.renderStrands(sim, act);
    // bottom: the alert level, one bar with a marker per stage (it never goes back)
    setStyle($('#det-fill'), 'width', Math.min(100, d.alert).toFixed(1) + '%');
    if (this.stage !== d.stage) {
      const chip = $('#det-state');
      chip.className = 'state-chip s' + d.stage;
      chip.textContent = STAGE_NAMES[d.stage];
      if (this.stage !== undefined && !reduceMotion) { const el = $('#detect'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
      this.stage = d.stage;
    }
    // what the view and the gesture put the whole map in
    const it = state.input && state.input.intent;
    gm.classList.toggle('opening', !!state.view.opening);
    gm.classList.toggle('clview', !!state.view.strand);
    gm.classList.toggle('gmode', !!it && it.kind === 'link');
    const known = this.wormKnows(sim);
    this.renderCves(sim, known);
    this.renderGraph(known);
    this.renderOrders();
    this.renderBubbles();
    this.renderPanel();
    this.renderInside();
  }

  /* a countdown per strand under analysis: when it runs out, every copy of that strand is deleted */
  /** @param {Sim} sim @param {ReturnType<Sim['activeNodes']>} act the copies running */
  renderStrands(sim, act) {
    const rows = Object.entries(sim.def.analyses).map(([name, a]) => ({ name, left: sim.remaining(a), copies: act.filter((m) => m.strand === name).length }));
    const el = $('#strands');
    const key = rows.map((r) => r.name).join('|');
    if (el.dataset.key !== key) {
      el.dataset.key = key;
      el.innerHTML = rows.map((r) => `<div class="strand" data-strand="${esc(r.name)}" role="button" tabindex="0" aria-label="Show the copies of strand ${esc(r.name)}"><span class="sn">${esc(r.name)}</span><div class="track"><i></i></div><b>${I.worm}<span class="sc"></span></b></div>`).join('');
    }
    rows.forEach((r, i) => {
      const row = el.children[i];
      setStyle(row.querySelector('i'), 'width', (r.left * 100).toFixed(1) + '%');
      setText(row.querySelector('.sc'), r.copies);
      row.classList.toggle('low', r.left < 0.2);
      row.classList.toggle('on', this.state.view.strand === r.name);
    });
  }

  /* ---------- attack vectors: one colour per vulnerability the worm knows ----------
   * Clean machines show a pip for every hole the worm could use there (hollow once patched);
   * the legend counts the machines still open per vulnerability. Colours avoid the map's
   * meanings (red = worm, yellow = danger, blue = defenders, purple = prompts). */
  /** @param {Sim} sim @returns {Set<string>} */
  wormKnows(sim) {
    const out = new Set();
    for (const n of sim.activeNodes()) if (n.knows) for (const v of n.knows) out.add(v);
    return out;
  }
  /** @param {string} vid */
  cveColor(vid) {
    if (!(vid in this.cveIdx)) this.cveIdx[vid] = Object.keys(this.cveIdx).length;
    const i = this.cveIdx[vid] % Renderer.CVE_COLORS.length;
    return `var(--hole${i}, ${Renderer.CVE_COLORS[i]})`; // a style can swap the hole colours
  }
  /** @param {string} vid @param {boolean | number} [patched] truthy: patched */
  pip(vid, patched) { return `<i class="pip${patched ? ' patched' : ''}" style="--c:${this.cveColor(vid)}" aria-hidden="true"></i>`; }
  // holes the worm knows on this machine: [vid, patched], open ones first
  /** @param {Sim} sim @param {Machine} n @param {Set<string>} known @returns {Hole[]} */
  holesOn(sim, n, known) {
    return [...known].filter((vid) => n.stack.includes(sim.vulns[vid].software))
      .map((vid) => /** @type {Hole} */ ([vid, n.patched.has(vid)])).sort((a, b) => Number(a[1]) - Number(b[1]) || this.cveIdx[a[0]] - this.cveIdx[b[0]]);
  }
  /** @param {GraphNode} gn @param {Hole[]} holes */
  pipsSvg(gn, holes) {
    const R = this.map.ringR(gn);
    return holes.map(([vid, patched], i) => {
      const a = ((14 + i * 19) * Math.PI) / 180; // along the ring, from the lower right
      return `<circle class="cpip${patched ? ' patched' : ''}" cx="${(R * Math.cos(a)).toFixed(1)}" cy="${(R * Math.sin(a)).toFixed(1)}" r="3.6" style="--c:${this.cveColor(vid)}"/>`;
    }).join('');
  }
  /** @param {Sim} sim @param {Set<string>} known */
  renderCves(sim, known) {
    for (const v of known) this.cveColor(v);
    const rows = [...known].map((vid) => {
      let open = 0, patched = 0;
      for (const n of Object.values(sim.nodes)) {
        if (!sim.isKnown(n) || !sim.isScanned(n) || !n.stack.includes(sim.vulns[vid].software)) continue;
        if (n.patched.has(vid)) patched++;
        else if (n.infection === 'clean') open++;
      }
      return { vid, open, patched };
    }).sort((a, b) => this.cveIdx[a.vid] - this.cveIdx[b.vid]);
    const key = rows.map((r) => `${r.vid}:${r.open}:${r.patched}`).join('|');
    if (key === this.cveKey) return;
    this.cveKey = key;
    const el = $('#cves');
    el.innerHTML = rows.map((r) => {
      const gone = !r.open && r.patched;
      return `<span class="cl${gone ? ' gone' : ''}" title="${esc(sim.vulns[r.vid].name)}: ${r.open} machine${r.open === 1 ? '' : 's'} open · ${r.patched} patched">${this.pip(r.vid, gone)}${esc(sim.vulns[r.vid].name)}<b>${r.open}</b></span>`;
    }).join('');
    $('.legend').classList.toggle('has-cves', rows.length > 0);
  }

  /** @param {Set<string>} known */
  renderGraph(known) {
    const { state, map, traffic } = this, q = state.q;
    const sim = state.sim, v = state.view, gs = state.input;
    // a strand's copies stand out while its countdown is open; a copy held to the end stays lit
    const sv = v.strand;
    const held = gs && gs.phase === 'held' ? gs.id : null;
    for (const g of /** @type {NodeListOf<SVGGElement>} */ (document.querySelectorAll('#graph [data-node]'))) {
      const n = sim.nodes[g.dataset.node];
      const st = q.state(n);
      const act = q.active(n); // the worm runs there, and the map shows it already
      const s = st === 'unknown' || !act ? 0 : Math.min(100, n.heat);
      const fw = sim.ai && sim.def.firewall && map.graph.byId[n.id].isRouter ? (sim.hasHole(n) ? ' fw fw-open' : ' fw') : '';
      const watched = act && sim.watched(n) ? ' watched' : '';
      const waits = sim.ai && act && this.waitsBadge(n) ? ' waits' : '';
      const clm = act && sv && n.strand === sv ? ' clm' : '';
      const low = sim.ai && act && sim.lyingLow(n) ? ' low' : '';
      const run = st === 'captured' ? ` run l${sim.mode !== 'aiWorm' ? 3 : sim.lyingLow(n) ? 0 : map.LIT[n.setting] || 0}` : '';
      const cls = `nd ${st}${run}${v.selected === n.id ? ' sel' : ''}${n.board && act ? ' board' : ''}${n.admin && act ? ' admin' : ''}${s >= 1 ? ' hot' : ''}${s >= 66 ? ' sus-hi' : ''}${fw}${watched}${waits}${clm}${low}${held === n.id ? ' held' : ''}`;
      if (g.getAttribute('class') !== cls) g.setAttribute('class', cls);
      // heat fill: the icon fills up with red as a detection gets more likely
      const frac = st === 'captured' ? s / 100 : 0;
      const rect = /** @type {SVGRectElement} */ (g.querySelector('.fill'));
      const top = +rect.dataset.top, bottom = +rect.dataset.bottom;
      const h = (bottom - top + 2) * frac;
      setAttr(rect, 'y', (bottom + 1 - h).toFixed(1));
      setAttr(rect, 'height', h.toFixed(1));
      // attack vectors: holes the worm knows on machines it has not taken yet
      const holes = st === 'clean' && known && q.scanned(n) ? this.holesOn(sim, n, known) : [];
      const hk = holes.map((h) => h[0] + (h[1] ? '-' : '+')).join();
      if (g.dataset.holes !== hk) { g.dataset.holes = hk; g.querySelector('.cves').innerHTML = this.pipsSvg(map.graph.byId[n.id], holes); }
    }
    // edges: red where both ends run the worm, faded towards unknown machines; lit while packets pass
    for (const line of /** @type {NodeListOf<SVGLineElement>} */ (document.querySelectorAll('#graph [data-edge]'))) {
      const e = map.graph.edges[+line.dataset.edge];
      const a = sim.nodes[e.a], b = sim.nodes[e.b];
      const on = traffic.lit(e.a, e.b);
      const cls = `edge ${e.type}${q.active(a) && q.active(b) ? ' hot' : ''}${on ? ' comm' : ''}${!q.known(a) || !q.known(b) ? ' fog' : ''}`;
      if (line.getAttribute('class') !== cls) line.setAttribute('class', cls);
    }
  }

  /* ---------- attack orders: a line from the copy to its target ---------- */
  renderOrders() {
    const { state, map } = this;
    const layer = /** @type {SVGGElement} */ ($('#orders'));
    if (!layer) return;
    const list = Object.entries(state.orders).filter(([src, o]) => map.graph.byId[src] && map.graph.byId[o.target]);
    const key = list.map(([src, o]) => `${src}>${o.target}${o.stalled ? '-' : ''}`).join('|');
    if (layer.dataset.k === key) return;
    layer.dataset.k = key;
    layer.innerHTML = list.map(([src, o]) => {
      const a = map.graph.byId[src], t = map.graph.byId[o.target], R = map.ringR(t) + 5;
      return `<g class="order${o.stalled ? ' stalled' : ''}" data-order="${src}"><line class="ord" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${t.x.toFixed(1)}" y2="${t.y.toFixed(1)}"/>
          <circle class="ord-t" cx="${t.x.toFixed(1)}" cy="${t.y.toFixed(1)}" r="${R.toFixed(1)}"/></g>`;
    }).join('');
  }

  /* ---------- prompt bubbles: one next to every copy that waits for you ---------- */
  /* A copy that waits for a prompt: a thought bubble pops up and slowly fades away (a notification);
   * then a small brain badge on the machine says it is still waiting. */
  /** @param {Machine} n */
  waitsBadge(n) { const b = this.bubbles[n.id]; return !!b && now() - b.born > Renderer.BUBBLE_SHOW; }
  renderBubbles() {
    const { state, map } = this, q = state.q;
    const sim = state.sim, layer = /** @type {SVGGElement} */ ($('#bubbles'));
    if (!layer || !sim.ai) return;
    const waiting = new Set(sim.waiting().filter((n) => q.active(n)).map((n) => n.id));
    const t = now();
    for (const [id, b] of Object.entries(this.bubbles)) {
      const gone = !waiting.has(id);
      if (!gone && (b.faded || t - b.born < Renderer.BUBBLE_SHOW + Renderer.BUBBLE_FADE)) continue;
      const el = layer.querySelector(`[data-bubble="${id}"]`);
      if (el) el.remove();
      if (gone) delete this.bubbles[id]; else b.faded = true;
    }
    const open = state.view.selected;
    for (const id of waiting) {
      if (!this.bubbles[id]) {
        const gn = map.graph.byId[id];
        const spot = this.bubbleSpot(gn);
        this.bubbles[id] = Object.assign(spot, { born: t });
        const { bx, by, tail } = spot;
        const g = document.createElementNS(SVGNS, 'g');
        g.setAttribute('class', 'bubble' + (reduceMotion ? ' still' : ''));
        g.setAttribute('data-bubble', id);
        g.setAttribute('role', 'button');
        g.setAttribute('tabindex', '0');
        g.setAttribute('aria-label', `${id} waits for a prompt`);
        g.innerHTML = `<path class="tail" d="${tail}"/><circle class="bub" cx="${bx}" cy="${by}" r="16"/>
            <g transform="translate(${bx - 7.2} ${by - 7.2}) scale(.6)" fill="none" stroke="#D58CFF" stroke-width="2.6" stroke-linecap="round"><path d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a3 3 0 00-3-1zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1"/></g>
            <circle class="hit" cx="${bx}" cy="${by}" r="24"/>`;
        layer.appendChild(g);
      }
      const el = layer.querySelector(`[data-bubble="${id}"]`);
      if (el) el.classList.toggle('open', open === id);
    }
  }

  /* Put the bubble where it covers the fewest other machines and stays on the board. */
  /** @param {GraphNode} gn @returns {{ bx: number, by: number, tail: string }} */
  bubbleSpot(gn) {
    const { graph } = this.map;
    const sh = shapeOf(gn.icon), dist = sh.r + 30, W = graph.W, H = graph.H;
    let best = null;
    [-45, -135, -90, 0, 180, 45, 135, 90].forEach((deg, order) => {
      const a = (deg * Math.PI) / 180, bx = gn.x + dist * Math.cos(a), by = gn.y + dist * Math.sin(a);
      let m = 120;
      for (const o of graph.nodes) {
        if (o !== gn) m = Math.min(m, Math.hypot(o.x - bx, o.y - by), Math.hypot(o.x - bx, o.y + 26 - by));
        const lx = o.x + o.label.dx + (o.label.anchor === 'start' ? 14 : o.label.anchor === 'end' ? -14 : 0), ly = o.y + o.label.dy - 4; // names stay readable
        m = Math.min(m, Math.hypot((lx - bx) * 0.7, ly - by) + 4);
      }
      for (const b of Object.values(this.bubbles)) if (!b.faded) m = Math.min(m, Math.hypot(b.bx - bx, b.by - by) - 8); // keep clear of other bubbles
      const inside = bx > 34 && bx < W - 34 && by > 34 && by < H - 30;
      const score = m - (inside ? 0 : 300) - order * 2;
      if (!best || score > best.score) best = { score, bx, by, a };
    });
    const { bx, by, a } = best;
    const ux = -Math.cos(a), uy = -Math.sin(a); // from the bubble towards the machine
    const px = -uy * 6, py = ux * 6;
    const tail = `M${(bx + px).toFixed(1)} ${(by + py).toFixed(1)} L${(gn.x - ux * (sh.r + 3)).toFixed(1)} ${(gn.y - uy * (sh.r + 3)).toFixed(1)} L${(bx - px).toFixed(1)} ${(by - py).toFixed(1)}Z`;
    return { bx: +bx.toFixed(1), by: +by.toFixed(1), tail };
  }

  /* ---------- the strip (a selected copy) or the defenders' panel ----------
   * It is rebuilt when what it shows changed: at once for what the player changed (the copy, the setting), at
   * most every 250 ms for the numbers, and never under a finger (buttons must not swap while pressed). */
  renderPanel() {
    const { state } = this;
    const sim = state.sim, v = state.view, gm = $('#game');
    const id = v.selected, mode = id ? 'node' : v.defense ? 'defense' : null;
    const c = id && state.isAI ? sim.clusterFor(sim.nodes[id]) : null;
    const sig = `${mode}:${id || ''}:${c ? c.setting : ''}`;
    const panel = $('#panel'), strip = $('#strip');
    const changed = sig !== this.panelSig;
    if (changed && (mode || this.panelSig)) {
      const was = this.panelSig.split(':')[0];
      if (was !== mode) { // opened, closed or swapped
        panel.hidden = mode !== 'defense'; strip.hidden = mode !== 'node';
        if (mode !== 'defense') panel.innerHTML = '';
        if (mode !== 'node') strip.innerHTML = '';
        gm.classList.toggle('with-panel', mode === 'defense');
        gm.classList.toggle('with-strip', mode === 'node');
      }
      this.panelSig = sig; this.panelKey = '';
    }
    if (!mode || (!changed && (this.panelTouch || performance.now() - this.panelAt < 250))) return;
    this.panelAt = performance.now();
    const html = mode === 'node' ? this.nodeStrip(sim, sim.nodes[id]) : this.defensePanel(sim);
    if (html === this.panelKey) return;
    this.panelKey = html;
    const el = mode === 'node' ? strip : panel;
    const f = /** @type {HTMLElement | null} */ (document.activeElement && el.contains(document.activeElement) ? document.activeElement : null);
    const fsel = f && (f.dataset.set ? `[data-set="${f.dataset.set}"]` : f.hasAttribute('data-pclose') ? '[data-pclose]' : null);
    el.innerHTML = html;
    if (fsel) { const g = $(fsel, el); if (g) g.focus(); }
  }

  /* a selected copy: name and type with its cluster, compute power with the cluster's setting, suspicion.
   * A classic worm's setting is locked at High: it cannot throttle itself. */
  /** @param {Sim} sim @param {Machine} n */
  nodeStrip(sim, n) {
    const { state } = this;
    const gn = this.map.graph.byId[n.id];
    const c = state.isAI ? sim.clusterFor(n) : null;
    const used = sim.usedCU(n), frac = n.cu > 0 ? Math.min(1, used / n.cu) : 0;
    const size = c ? sim.clusterNodes(c).length : 0;
    const info = c ? `${size} cop${size === 1 ? 'y' : 'ies'} · ${sim.capacity(c)} CU${n.strand ? ' · ' + esc(n.strand) : ''}` : n.strand ? esc(n.strand) : '';
    const current = c ? c.setting : 'high';
    const ctl = `<div class="seg-ctl ${state.isAI ? '' : 'locked'}" role="group" aria-label="Compute power">${[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([k, label]) =>
      `<button data-set="${k}" data-for="${n.id}" aria-pressed="${current === k}" ${state.isAI ? '' : 'disabled'}>${label}</button>`).join('')}</div>`;
    return `<div class="s-id">${shapeIcon(gn.icon, 'cap', 22)}<span class="pname"><span class="mono">${esc(n.id)}</span><small>${esc(n.t.name)}${info ? ` · <span class="mono">${info}</span>` : ''}</small></span></div>
        <div class="meter"><div class="mrow"><span>${boltIco()} Compute power</span><span class="mono">${fmt1(used)} of ${n.cu} CU</span></div><div class="bar cu"><i style="width:${(frac * 100).toFixed(0)}%"></i></div></div>
        ${ctl}
        <div class="meter"><div class="mrow"><span>Suspicion</span><span class="mono">${Math.floor(n.heat)} %</span></div><div class="bar${n.heat >= 66 ? ' sus-hi' : ''}"><i style="width:${n.heat.toFixed(0)}%;background:${heatColor(n.heat)}"></i></div></div>`;
  }

  /** @param {Sim} sim */
  defensePanel(sim) {
    const d = sim.def;
    const cms = sim.activeCMs();
    const timers = Object.values(sim.timers);
    return `<div class="phead"><h3>Defenders</h3><button class="icon-btn" data-pclose aria-label="Close">${I.close}</button></div>
        <p><span class="state-chip s${d.stage}">${esc(sim.stageName())}</span></p>
        ${cms.length ? `<div class="small muted">Countermeasures</div><div class="stack">${cms.map((c) => `<span class="chip ice-chip">${esc(c)}</span>`).join('')}</div>` : ''}
        <div class="small muted">Vulnerabilities in use</div>
        ${timers.length ? timers.map((t) => {
          const v = sim.vulns[t.vuln];
          return `<div class="cve"><b>${t.vuln in this.cveIdx ? this.pip(t.vuln) : ''}${esc(v.name)}</b><div class="steps">${[1, 2, 3, 4, 5, 6].map((k) => `<i class="${t.stage >= k ? 'on' : ''} ${k === 6 ? 'last' : ''}"></i>`).join('')}</div>
            <span class="st">${t.stage === 0 ? 'unknown to the defenders' : v.origin === 'nDay' ? 'public n-day, patch exists' : esc(CVE_STAGES[t.stage])}</span></div>`;
        }).join('') : '<p class="small muted">None yet.</p>'}`;
  }

  /* ---------- inside a machine: a blank screen for now, with a way back ----------
   * It is there while the player is inside (the inside mode) and while the map zooms in or out (the zoom mode);
   * the zoom track opens it from the copy's ring. */
  renderInside() {
    const { state } = this;
    const z = state.findMode('zoom'), want = state.view.inside || (z && z.id) || null;
    let el = $('#inside');
    if (want && el && el.dataset.id !== want) { el.remove(); el = null; }
    if (!want) {
      if (el) {
        const back = el.contains(document.activeElement) && this.inside && this.map.nodeEl(this.inside);
        el.remove();
        if (back) back.focus({ preventScroll: true }); // keyboard focus returns to the copy
      }
      this.inside = null;
      return;
    }
    this.inside = want;
    if (el) return;
    el = document.createElement('div');
    el.className = 'inside';
    el.id = 'inside';
    el.dataset.id = want;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', `Inside ${want}`);
    el.style.opacity = '0';
    el.innerHTML = `<button class="icon-btn" data-exit aria-label="Back">${I.back}</button>`;
    $('#game').appendChild(el);
    $('[data-exit]', el).focus({ preventScroll: true });
  }
}
