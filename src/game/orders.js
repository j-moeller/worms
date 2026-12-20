/* Attack orders, carried out: an order (actions.js) says which machine a copy's cluster works on. Whenever the
 * cluster is ready it takes the next step on it, until the machine is taken: it scans it for holes, exploits a
 * hole it can reach (again after a miss), or, with no hole known, researches one in the machine's software. An
 * order with nothing to do right now is marked stalled (grey on the map). Stepped with the frame. */
(function () {
  'use strict';
  const WG = window.WG, game = WG.game;
  const { now } = WG.kit;
  let G = null;
  game.onSession((s) => { G = s; });

  // the next step of an order as a skill the cluster can run, or null when there is nothing it can do now
  function orderStep(c, src, tid) {
    const sim = G.sim, a = sim.nodes[src], t = sim.nodes[tid], ms = sim.awake(c);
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
    const hit = sim.options(c).find((o) => game.AIMED.has(o.skill) && o.target === tid && !o.why);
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
    return o.why ? null : o;
  }
  function tick() {
    const sim = G.sim, t0 = now(), ready = {};
    for (const [src, od] of Object.entries(G.orders)) {
      const a = sim.nodes[src], t = sim.nodes[od.target];
      if (!sim.active(a) || sim.active(t) || t.infection !== 'clean' || !t.online) { delete G.orders[src]; continue; } // taken, or gone
      const c = sim.clusterFor(a);
      if (!c) continue;
      if (t0 - od.checked > 300) { od.checked = t0; od.stalled = !orderStep(c, src, od.target); } // greyed on the map
      if (!c.cool && t0 - od.tried > 250) (ready[c.id] = ready[c.id] || []).push(src);
    }
    // a ready cluster serves the order it served longest ago
    for (const [cid, srcs] of Object.entries(ready)) {
      srcs.sort((x, y) => G.orders[x].last - G.orders[y].last);
      for (const src of srcs) {
        const od = G.orders[src], step = orderStep(sim.ai.clusters[cid], src, od.target);
        od.tried = t0;
        if (!step) continue;
        od.last = t0;
        game.act.run(cid, step);
        break;
      }
    }
  }

  game.orders = { tick, step: orderStep };
})();
