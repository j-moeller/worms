/* Render: the state, drawn. Every frame the HUD, the map's machines and links, the orders, the bubbles, the
 * strip or the defenders' panel and the inside of a machine are brought in line with the state (the engine,
 * the view, the orders, the gesture). Drawing changes nothing in the game. Everything is worked out again each
 * frame, with no flags saying what changed (the rules change too often for those to stay right); the DOM is
 * only written where it shows something else (setText, setAttr, setStyle; keys for the larger pieces). It hears when a finger is on the strip or the panel (panel:touch) and when the map is
 * laid out again (map:mounted).
 * Movement is anim.ts, one-shot effects fx.ts. */
import { $, fmt, fmt1, reduceMotion, now, heatColor, setText, setAttr, setStyle } from '../kit.ts';
import { h, svgEl, fill } from '../dom.ts';
import type { Kid } from '../dom.ts';
import { icon, boltIco, shapeIcon } from '../icons.ts';
import { STAGE_NAMES, CVE_STAGES } from '../data.ts';
import { shapeOf } from '../graph.ts';
import type { GraphNode } from '../graph.ts';
import type { NodeId, Parts } from '../types.ts';
import type { Sim, Machine } from '../sim.js';
import type { GameState } from './state.ts';
import type { MapView } from './map.ts';
import type { Traffic } from './traffic.ts';

/** A prompt bubble on the map: where it is, its tail, when it popped up, whether it has faded away */
export interface Bubble { bx: number; by: number; tail: string; born: number; faded?: boolean }
/** A hole the worm knows on a machine: the vulnerability, and whether it is patched there */
export type Hole = [vid: string, patched: boolean];

export class Renderer {
  static readonly key = 'render';
  static readonly needs = ['state', 'bus', 'map', 'traffic'] as const;
  /** the vulnerabilities' colours, in the order the worm learns them (a style can swap them: --hole0 …) */
  static readonly CVE_COLORS = ['#FF9F45', '#36D6B5', '#8C9BFF', '#F2EEE6', '#FF8FB8', '#C8A27A', '#B7E46B'];
  /** a prompt bubble shows this long (ms), then fades away over BUBBLE_FADE */
  static readonly BUBBLE_SHOW = 2000;
  static readonly BUBBLE_FADE = 2600;

  readonly state: GameState;
  readonly map: MapView;
  readonly traffic: Traffic;
  /** each vulnerability's colour, as an index into CVE_COLORS */
  cveIdx: Record<string, number> = {};
  cveKey = ''; // what the legend shows
  /** the alert stage the chip shows */
  stage: number | undefined = undefined;
  goalShown = false;
  /** the prompt bubbles, by copy */
  bubbles: Record<NodeId, Bubble> = {};
  panelKey: HTMLElement | null = null; // what the strip or the panel shows (a copy, to compare with)
  panelAt = 0; // when it was last built
  panelSig = ''; // what it is for: 'node:id:setting', 'defense::' …
  panelTouch = false; // a finger is on it
  /** the machine whose inside is shown */
  inside: NodeId | null = null;

  constructor({ state, bus, map, traffic }: Pick<Parts, 'state' | 'bus' | 'map' | 'traffic'>) {
    this.state = state;
    this.map = map;
    this.traffic = traffic;
    for (const v of state.sim.malware.exploits) this.cveColor(v);
    bus.on('panel:touch', ({ down }) => { this.panelTouch = down; });
    bus.on('map:mounted', () => { this.bubbles = {}; });
  }

  draw(): void {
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
  /** act: the copies running */
  renderStrands(sim: Sim, act: Machine[]): void {
    const rows = Object.entries(sim.def.analyses).map(([name, a]) => ({ name, left: sim.remaining(a), copies: act.filter((m) => m.strand === name).length }));
    const el = $('#strands');
    const key = rows.map((r) => r.name).join('|');
    if (el.dataset.key !== key) {
      el.dataset.key = key;
      fill(el, rows.map((r) => h('div', { class: 'strand', 'data-strand': r.name, role: 'button', tabindex: 0, 'aria-label': `Show the copies of strand ${r.name}` },
        h('span', { class: 'sn' }, r.name), h('div', { class: 'track' }, h('i')), h('b', null, icon('worm'), h('span', { class: 'sc' })))));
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
  wormKnows(sim: Sim): Set<string> {
    const out = new Set<string>();
    for (const n of sim.activeNodes()) if (n.knows) for (const v of n.knows) out.add(v);
    return out;
  }
  cveColor(vid: string): string {
    if (!(vid in this.cveIdx)) this.cveIdx[vid] = Object.keys(this.cveIdx).length;
    return Renderer.holeColor(this.cveIdx[vid]);
  }
  /** the i-th vulnerability's colour (a style can swap the hole colours) */
  static holeColor(i: number): string {
    const k = i % Renderer.CVE_COLORS.length;
    return `var(--hole${k}, ${Renderer.CVE_COLORS[k]})`;
  }
  /** patched: truthy when patched */
  pip(vid: string, patched?: boolean | number): HTMLElement { return h('i', { class: `pip${patched ? ' patched' : ''}`, style: `--c:${this.cveColor(vid)}`, 'aria-hidden': 'true' }); }
  // holes the worm knows on this machine: [vid, patched], open ones first
  holesOn(sim: Sim, n: Machine, known: Set<string>): Hole[] {
    return [...known].filter((vid) => n.stack.includes(sim.vulns[vid].software))
      .map((vid): Hole => [vid, n.patched.has(vid)]).sort((a, b) => Number(a[1]) - Number(b[1]) || this.cveIdx[a[0]] - this.cveIdx[b[0]]);
  }
  pipsSvg(gn: GraphNode, holes: Hole[]): SVGCircleElement[] {
    return holes.map(([vid, patched], i) => {
      const p = this.map.holeAt(gn, i);
      return svgEl('circle', { class: `cpip${patched ? ' patched' : ''}`, cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: 3.6, style: `--c:${this.cveColor(vid)}` });
    });
  }
  renderCves(sim: Sim, known: Set<string>): void {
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
    fill(el, rows.map((r) => {
      const gone = !r.open && r.patched, name = sim.vulns[r.vid].name;
      return h('span', { class: `cl${gone ? ' gone' : ''}`, title: `${name}: ${r.open} machine${r.open === 1 ? '' : 's'} open · ${r.patched} patched` }, this.pip(r.vid, gone), name, h('b', null, r.open));
    }));
    $('.legend').classList.toggle('has-cves', rows.length > 0);
  }

  renderGraph(known: Set<string>): void {
    const { state, map, traffic } = this, q = state.q;
    const sim = state.sim, v = state.view, gs = state.input;
    // a strand's copies stand out while its countdown is open; a copy held to the end stays lit
    const sv = v.strand;
    const held = gs && gs.phase === 'held' ? gs.id : null;
    for (const g of document.querySelectorAll<SVGGElement>('#graph [data-node]')) {
      const n = sim.nodes[g.dataset.node!];
      const st = q.state(n);
      const act = q.active(n); // the worm runs there, and the map shows it already
      const s = st === 'unknown' || !act ? 0 : Math.min(100, n.heat);
      const fw = sim.ai && sim.def.firewall && map.graph!.byId[n.id].isRouter ? (sim.hasHole(n) ? ' fw fw-open' : ' fw') : '';
      const watched = act && sim.watched(n) ? ' watched' : '';
      const waits = sim.ai && act && this.waitsBadge(n) ? ' waits' : '';
      const clm = act && sv && n.strand === sv ? ' clm' : '';
      const low = sim.ai && act && sim.lyingLow(n) ? ' low' : '';
      const run = st === 'captured' ? ` run l${sim.mode !== 'aiWorm' ? 3 : sim.lyingLow(n) ? 0 : map.LIT[n.setting] || 0}` : '';
      const cls = `nd ${st}${run}${v.selected === n.id ? ' sel' : ''}${n.board && act ? ' board' : ''}${n.admin && act ? ' admin' : ''}${s >= 1 ? ' hot' : ''}${s >= 66 ? ' sus-hi' : ''}${fw}${watched}${waits}${clm}${low}${held === n.id ? ' held' : ''}`;
      if (g.getAttribute('class') !== cls) g.setAttribute('class', cls);
      // heat fill: the icon fills up with red as a detection gets more likely
      const frac = st === 'captured' ? s / 100 : 0;
      const rect = g.querySelector('.fill') as SVGRectElement;
      const top = +rect.dataset.top!, bottom = +rect.dataset.bottom!;
      const fh = (bottom - top + 2) * frac;
      setAttr(rect, 'y', (bottom + 1 - fh).toFixed(1));
      setAttr(rect, 'height', fh.toFixed(1));
      // attack vectors: holes the worm knows on machines it has not taken yet
      const holes = st === 'clean' && known && q.scanned(n) ? this.holesOn(sim, n, known) : [];
      const hk = holes.map((x) => x[0] + (x[1] ? '-' : '+')).join();
      if (g.dataset.holes !== hk) { g.dataset.holes = hk; g.querySelector('.cves')!.replaceChildren(...this.pipsSvg(map.graph!.byId[n.id], holes)); }
    }
    // edges: red where both ends run the worm, faded towards unknown machines; lit while packets pass
    for (const line of document.querySelectorAll<SVGLineElement>('#graph [data-edge]')) {
      const e = map.graph!.edges[+line.dataset.edge!];
      const a = sim.nodes[e.a], b = sim.nodes[e.b];
      const on = traffic.lit(e.a, e.b);
      const cls = `edge ${e.type}${q.active(a) && q.active(b) ? ' hot' : ''}${on ? ' comm' : ''}${!q.known(a) || !q.known(b) ? ' fog' : ''}`;
      if (line.getAttribute('class') !== cls) line.setAttribute('class', cls);
    }
  }

  /* ---------- attack orders: a line from the copy to its target ---------- */
  renderOrders(): void {
    const { state, map } = this;
    const layer = $<SVGGElement>('#orders');
    if (!layer) return;
    const list = Object.entries(state.orders).filter(([src, o]) => map.graph!.byId[src] && map.graph!.byId[o.target]);
    const key = list.map(([src, o]) => `${src}>${o.target}${o.stalled ? '-' : ''}`).join('|');
    if (layer.dataset.k === key) return;
    layer.dataset.k = key;
    fill(layer, list.map(([src, o]) => {
      const a = map.graph!.byId[src], t = map.graph!.byId[o.target], R = map.ringR(t) + 5;
      return svgEl('g', { class: `order${o.stalled ? ' stalled' : ''}`, 'data-order': src },
        svgEl('line', { class: 'ord', x1: a.x.toFixed(1), y1: a.y.toFixed(1), x2: t.x.toFixed(1), y2: t.y.toFixed(1) }),
        svgEl('circle', { class: 'ord-t', cx: t.x.toFixed(1), cy: t.y.toFixed(1), r: R.toFixed(1) }));
    }));
  }

  /* ---------- prompt bubbles: one next to every copy that waits for you ---------- */
  /* A copy that waits for a prompt: a thought bubble pops up and slowly fades away (a notification);
   * then a small brain badge on the machine says it is still waiting. */
  waitsBadge(n: Machine): boolean { const b = this.bubbles[n.id]; return !!b && now() - b.born > Renderer.BUBBLE_SHOW; }
  renderBubbles(): void {
    const { state, map } = this, q = state.q;
    const sim = state.sim, layer = $<SVGGElement>('#bubbles');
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
        const gn = map.graph!.byId[id];
        const spot = this.bubbleSpot(gn);
        this.bubbles[id] = Object.assign(spot, { born: t });
        const { bx, by, tail } = spot;
        layer.appendChild(svgEl('g', { class: 'bubble' + (reduceMotion ? ' still' : ''), 'data-bubble': id, role: 'button', tabindex: 0, 'aria-label': `${id} waits for a prompt` },
          svgEl('path', { class: 'tail', d: tail }), svgEl('circle', { class: 'bub', cx: bx, cy: by, r: 16 }),
          svgEl('g', { transform: `translate(${bx - 7.2} ${by - 7.2}) scale(.6)`, fill: 'none', stroke: '#D58CFF', 'stroke-width': 2.6, 'stroke-linecap': 'round' },
            svgEl('path', { d: 'M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a3 3 0 00-3-1zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1' })),
          svgEl('circle', { class: 'hit', cx: bx, cy: by, r: 24 })));
      }
      const el = layer.querySelector(`[data-bubble="${id}"]`);
      if (el) el.classList.toggle('open', open === id);
    }
  }

  /* Put the bubble where it covers the fewest other machines and stays on the board. */
  bubbleSpot(gn: GraphNode): { bx: number; by: number; tail: string } {
    const graph = this.map.graph!;
    const sh = shapeOf(gn.icon), dist = sh.r + 30, W = graph.W, H = graph.H;
    let best: { score: number; bx: number; by: number; a: number } | null = null;
    for (const [order, deg] of [-45, -135, -90, 0, 180, 45, 135, 90].entries()) {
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
    }
    const { bx, by, a } = best!;
    const ux = -Math.cos(a), uy = -Math.sin(a); // from the bubble towards the machine
    const px = -uy * 6, py = ux * 6;
    const tail = `M${(bx + px).toFixed(1)} ${(by + py).toFixed(1)} L${(gn.x - ux * (sh.r + 3)).toFixed(1)} ${(gn.y - uy * (sh.r + 3)).toFixed(1)} L${(bx - px).toFixed(1)} ${(by - py).toFixed(1)}Z`;
    return { bx: +bx.toFixed(1), by: +by.toFixed(1), tail };
  }

  /* ---------- the strip (a selected copy) or the defenders' panel ----------
   * It is rebuilt when what it shows changed: at once for what the player changed (the copy, the setting), at
   * most every 250 ms for the numbers, and never under a finger (buttons must not swap while pressed). */
  renderPanel(): void {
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
        if (mode !== 'defense') panel.replaceChildren();
        if (mode !== 'node') strip.replaceChildren();
        gm.classList.toggle('with-panel', mode === 'defense');
        gm.classList.toggle('with-strip', mode === 'node');
      }
      this.panelSig = sig; this.panelKey = null;
    }
    if (!mode || (!changed && (this.panelTouch || performance.now() - this.panelAt < 250))) return;
    this.panelAt = performance.now();
    const box = h('div', null, mode === 'node' ? this.nodeStrip(sim, sim.nodes[id!]) : this.defensePanel(sim));
    if (this.panelKey && box.isEqualNode(this.panelKey)) return; // the same as last time
    this.panelKey = box.cloneNode(true) as HTMLElement;
    const el = mode === 'node' ? strip : panel;
    const f = (document.activeElement && el.contains(document.activeElement) ? document.activeElement : null) as HTMLElement | null;
    const fsel = f && (f.dataset.set ? `[data-set="${f.dataset.set}"]` : f.hasAttribute('data-pclose') ? '[data-pclose]' : null);
    el.replaceChildren(...box.childNodes);
    if (fsel) { const g = $(fsel, el); if (g) g.focus(); }
  }

  /* a selected copy: name and type with its cluster, compute power with the cluster's setting, suspicion.
   * A classic worm's setting is locked at High: it cannot throttle itself. */
  nodeStrip(sim: Sim, n: Machine): Kid {
    const { state } = this;
    const gn = this.map.graph!.byId[n.id];
    const c = state.isAI ? sim.clusterFor(n) : null;
    const used = sim.usedCU(n), frac = n.cu > 0 ? Math.min(1, used / n.cu) : 0;
    const size = c ? sim.clusterNodes(c).length : 0;
    const info = c ? `${size} cop${size === 1 ? 'y' : 'ies'} · ${sim.capacity(c)} CU${n.strand ? ' · ' + n.strand : ''}` : n.strand || '';
    const current = c ? c.setting : 'high';
    const ctl = h('div', { class: `seg-ctl ${state.isAI ? '' : 'locked'}`, role: 'group', 'aria-label': 'Compute power' }, [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([k, label]) =>
      h('button', { 'data-set': k, 'data-for': n.id, 'aria-pressed': String(current === k), disabled: !state.isAI }, label)));
    const meter = (label: Kid, value: string, bar: HTMLElement) => h('div', { class: 'meter' }, h('div', { class: 'mrow' }, h('span', null, label), h('span', { class: 'mono' }, value)), bar);
    return [
      h('div', { class: 's-id' }, shapeIcon(gn.icon, 'cap', 22), h('span', { class: 'pname' }, h('span', { class: 'mono' }, n.id), h('small', null, n.t.name, info && [' · ', h('span', { class: 'mono' }, info)]))),
      meter([boltIco(), ' Compute power'], `${fmt1(used)} of ${n.cu} CU`, h('div', { class: 'bar cu' }, h('i', { style: `width:${(frac * 100).toFixed(0)}%` }))),
      ctl,
      meter('Suspicion', `${Math.floor(n.heat)} %`, h('div', { class: `bar${n.heat >= 66 ? ' sus-hi' : ''}` }, h('i', { style: `width:${n.heat.toFixed(0)}%;background:${heatColor(n.heat)}` })))];
  }

  defensePanel(sim: Sim): Kid {
    const d = sim.def;
    const cms = sim.activeCMs();
    const timers = Object.values(sim.timers);
    return [
      h('div', { class: 'phead' }, h('h3', null, 'Defenders'), h('button', { class: 'icon-btn', 'data-pclose': true, 'aria-label': 'Close' }, icon('close'))),
      h('p', null, h('span', { class: `state-chip s${d.stage}` }, sim.stageName())),
      cms.length > 0 && [h('div', { class: 'small muted' }, 'Countermeasures'), h('div', { class: 'stack' }, cms.map((c) => h('span', { class: 'chip ice-chip' }, c)))],
      h('div', { class: 'small muted' }, 'Vulnerabilities in use'),
      timers.length ? timers.map((t) => {
        const v = sim.vulns[t.vuln];
        return h('div', { class: 'cve' }, h('b', null, t.vuln in this.cveIdx && this.pip(t.vuln), v.name),
          h('div', { class: 'steps' }, [1, 2, 3, 4, 5, 6].map((k) => h('i', { class: `${t.stage >= k ? 'on' : ''} ${k === 6 ? 'last' : ''}` }))),
          h('span', { class: 'st' }, t.stage === 0 ? 'unknown to the defenders' : v.origin === 'nDay' ? 'public n-day, patch exists' : CVE_STAGES[t.stage]));
      }) : h('p', { class: 'small muted' }, 'None yet.')];
  }

  /* ---------- inside a machine: a blank screen for now, with a way back ----------
   * It is there while the player is inside (the inside mode) and while the map zooms in or out (the zoom mode);
   * the zoom track opens it from the copy's ring. */
  renderInside(): void {
    const { state } = this;
    const z = state.findMode('zoom'), want = state.view.inside || (z && z.id) || null;
    let el: HTMLElement | null = $('#inside');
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
    const back = h('button', { class: 'icon-btn', 'data-exit': true, 'aria-label': 'Back' }, icon('back'));
    el = h('div', { class: 'inside', id: 'inside', 'data-id': want, role: 'dialog', 'aria-label': `Inside ${want}`, style: 'opacity:0' }, back);
    $('#game').appendChild(el);
    back.focus({ preventScroll: true });
  }
}
