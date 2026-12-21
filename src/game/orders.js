/* Attack orders: the command 'order' says which machine a copy's cluster works on (the same order again stops
 * it). Whenever the cluster is ready it takes the next step on it, until the machine is taken: it scans it for
 * holes, exploits a hole it can reach (again after a miss), or, with no hole known, researches one in the
 * machine's software. An order with nothing to do right now is marked stalled (grey on the map). Stepped once
 * per engine tick, in game time (clock.js), so a recorded game replays the same. The only writer of
 * state.orders.
 *   command                  event
 *   order { src, target }    order:given { src, target } · order:stopped { src, target } */

/** @typedef {import('../types').NodeId} NodeId */
/** @typedef {import('../types').Commands} Commands */
/** @typedef {import('../types').SkillOption} SkillOption */
/** @typedef {import('./state.js').Cluster} Cluster */

export class Orders {
  static key = /** @type {const} */ ('orders');
  static needs = /** @type {const} */ (['state', 'bus', 'skills']);

  /** @param {Pick<import('../types').Parts, 'state' | 'bus' | 'skills'>} deps */
  constructor({ state, bus, skills }) {
    this.state = state;
    this.bus = bus;
    this.skills = skills;
    this.sim = state.sim;
    this.orders = state.orders;
    bus.handle('order', (d) => this.order(d));
  }

  /** @param {Commands['order']} d */
  order({ src, target }) {
    const sim = this.sim, orders = this.orders, cur = orders[src];
    if (cur && cur.target === target) { delete orders[src]; this.bus.emit('order:stopped', { src, target }); return; }
    if (!sim.nodes[src] || !sim.active(sim.nodes[src]) || !sim.nodes[target]) return; // the engine decides, not the map
    orders[src] = { target, last: -1, stalled: false };
    this.bus.emit('order:given', { src, target });
  }

  /**
   * the next step of an order as a skill the cluster can run, or null when there is nothing it can do now
   * @param {Cluster} c @param {NodeId} src @param {NodeId} tid @returns {SkillOption | null}
   */
  step(c, src, tid) {
    const sim = this.sim;
    const a = sim.nodes[src], t = sim.nodes[tid], ms = sim.awake(c);
    if (!ms.length) return null;
    const mine = ms.includes(a) ? [a, ...ms.filter((m) => m !== a)] : ms; // the copy the swipe came from goes first
    if (!sim.isScanned(t)) {
      for (const m of mine) {
        if (!sim.revealable(m.segs, true).includes(t)) continue;
        const o = sim.options(c, m).find((x) => x.skill === 'scan' && !x.why);
        if (o) return o;
      }
      return null;
    }
    const hit = sim.options(c).find((o) => this.state.AIMED.has(o.skill) && o.target === tid && !o.why);
    if (hit) {
      if (hit.src !== src && ms.includes(a)) {
        const v = [...a.knows].filter((x) => (sim.vulns[x].vector === 'prompt') === (hit.skill === 'prompt') && sim.canExploit(a, t, x))
          .sort((x, y) => sim.vulns[y].rel - sim.vulns[x].rel)[0];
        if (v) return Object.assign({}, hit, { src, vuln: v });
      }
      return hit;
    }
    // a hole is known that the cluster cannot reach from here: wait; none at all: research one
    for (const m of sim.clusterNodes(c)) for (const v of m.knows) if (t.stack.includes(sim.vulns[v].software) && !t.patched.has(v)) return null;
    const o = sim.researchFor(c, t, mine[0].id);
    return o.why ? null : /** @type {SkillOption} */ (o);
  }

  /* one engine tick: orders whose machine is taken or gone end; every ready cluster takes one step */
  tick() {
    const sim = this.sim, orders = this.orders;
    /** @type {Record<string, NodeId[]>} */
    const ready = {};
    for (const [src, od] of Object.entries(orders)) {
      const a = sim.nodes[src], t = sim.nodes[od.target];
      if (!sim.active(a) || sim.active(t) || t.infection !== 'clean' || !t.online) { delete orders[src]; continue; } // taken, or gone
      const c = sim.clusterFor(a);
      if (!c) continue;
      od.stalled = !this.step(c, src, od.target); // greyed on the map
      if (!c.cool && !od.stalled) (ready[c.id] = ready[c.id] || []).push(src);
    }
    // a ready cluster serves the order it served longest ago
    for (const [cid, srcs] of Object.entries(ready)) {
      srcs.sort((x, y) => orders[x].last - orders[y].last);
      for (const src of srcs) {
        const od = orders[src], next = this.step(sim.ai.clusters[cid], src, od.target);
        if (!next) continue;
        od.last = sim.tick;
        this.skills.run(cid, next);
        const t = sim.nodes[od.target];
        if (sim.active(t) || t.infection !== 'clean') delete orders[src]; // taken at once: the order is done
        break;
      }
    }
  }
}
